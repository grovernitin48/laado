import {
  BadRequestException, Body, ConflictException, Controller, Delete, Get, Inject, Injectable, Logger, Module, NotFoundException, Param, Patch,
  PayloadTooLargeException, Post, Req, Res, StreamableFile, UnauthorizedException, UnsupportedMediaTypeException, UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiHeader, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Prisma, type Document } from '@prisma/client';
import { createHash } from 'node:crypto';
import type { Response } from 'express';
import {
  MAX_DOCUMENTS_PER_USER, MAX_STORAGE_BYTES_PER_USER, documentCategories, documentCategorySchema, documentIdSchema, documentListSchema,
  documentMimeTypes, documentSchema, messageSchema, updateDocumentSchema,
  type DocumentCategory, type DocumentSummary, type UpdateDocumentInput,
} from '@laado/contracts';
import { BodySchema, CreatedResponseSchema, ResponseSchema, SchemaPipe } from '../../common/http';
import { OBJECT_STORAGE, newObjectKey, type ObjectStorage } from '../../platform/object-storage';
import { Database } from '../../platform/platform.module';
import { AuthModule } from '../auth/auth.module';
import { SessionGuard, type AuthenticatedRequest } from '../auth/session.guard';
import { inspectDocument, sanitizeDocumentName } from './file-validation';

const rejections = {
  empty: 'The file is empty.',
  unsupported: 'Only PDF, JPG and PNG files are supported.',
  malformed: 'This file appears to be damaged or incomplete.',
  dimensions: 'This image is too large to handle safely.',
} as const;

export function publicDocument(document: Document): DocumentSummary {
  return documentSchema.parse({
    id: document.id, name: document.name, mimeType: document.mimeType, sizeBytes: document.sizeBytes,
    category: document.category, createdAt: document.createdAt.toISOString(),
  });
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);
  constructor(@Inject(Database) private readonly db: Database, @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage) {}

  private async find(userId: string, id: string) {
    // Ownership is part of the lookup, so another user's document is indistinguishable from a missing one.
    const document = await this.db.document.findFirst({ where: { id, userId } });
    if (!document) throw new NotFoundException('Document not found.');
    return document;
  }

  async list(userId: string) {
    const documents = await this.db.document.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: MAX_DOCUMENTS_PER_USER });
    return documents.map(publicDocument);
  }

  async upload(userId: string, input: { declaredType: string; bytes: Buffer; name: string; category: DocumentCategory }) {
    const inspection = inspectDocument(input.bytes);
    if (!inspection.ok) throw new UnsupportedMediaTypeException(rejections[inspection.reason]);
    if (inspection.mimeType !== input.declaredType) throw new UnsupportedMediaTypeException('The file content does not match its type.');
    const key = newObjectKey();
    await this.storage.put(key, input.bytes);
    try {
      const document = await this.db.$transaction(async (tx) => {
        // Locking the owner serializes this user's uploads, so parallel requests cannot exceed the quota.
        const owner = await tx.user.updateMany({ where: { id: userId }, data: { updatedAt: new Date() } });
        if (owner.count !== 1) throw new UnauthorizedException('Please sign in to continue.');
        const usage = await tx.document.aggregate({ where: { userId }, _count: true, _sum: { sizeBytes: true } });
        if (usage._count >= MAX_DOCUMENTS_PER_USER || (usage._sum.sizeBytes ?? 0) + input.bytes.length > MAX_STORAGE_BYTES_PER_USER) {
          throw new PayloadTooLargeException('You have reached your storage limit. Delete a document to make room.');
        }
        const created = await tx.document.create({
          data: {
            userId, name: input.name, mimeType: inspection.mimeType, sizeBytes: input.bytes.length,
            sha256: createHash('sha256').update(input.bytes).digest('hex'), storageKey: key, category: input.category,
          },
        });
        await tx.auditEvent.create({ data: { userId, action: 'DOCUMENT_UPLOADED' } });
        return created;
      });
      return publicDocument(document);
    } catch (error) {
      // The object was written before its metadata; without metadata it must not remain.
      await this.discardObjects([key]);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('You have already uploaded this file.');
      }
      throw error;
    }
  }

  async content(userId: string, id: string) {
    const document = await this.find(userId, id);
    const bytes = await this.storage.get(document.storageKey);
    if (!bytes) throw new NotFoundException('The stored file is unavailable.');
    return { document, bytes };
  }

  async update(userId: string, id: string, input: UpdateDocumentInput) {
    const result = await this.db.document.updateMany({
      where: { id, userId },
      data: {
        ...(input.name === undefined ? {} : { name: sanitizeDocumentName(input.name) }),
        ...(input.category === undefined ? {} : { category: input.category }),
      },
    });
    if (result.count !== 1) throw new NotFoundException('Document not found.');
    return publicDocument(await this.find(userId, id));
  }

  async remove(userId: string, id: string) {
    const document = await this.find(userId, id);
    // Object first: a failure here loses nothing and can be retried. The reverse order could strand private bytes.
    await this.storage.delete(document.storageKey);
    await this.db.$transaction(async (tx) => {
      const deleted = await tx.document.deleteMany({ where: { id, userId } });
      if (deleted.count === 1) await tx.auditEvent.create({ data: { userId, action: 'DOCUMENT_DELETED' } });
    });
    return { message: 'Document deleted.' };
  }

  /** Removes every stored object of a user and fails loudly, so account deletion can stop before destroying metadata. */
  async purgeObjects(userId: string) {
    const documents = await this.db.document.findMany({ where: { userId }, select: { storageKey: true } });
    for (const document of documents) await this.storage.delete(document.storageKey);
  }

  /** Best-effort cleanup for objects whose metadata is already gone. Keys are random and safe to log. */
  async discardObjects(keys: string[]) {
    for (const key of keys) {
      try {
        await this.storage.delete(key);
      } catch {
        this.logger.error({ event: 'object_cleanup_failed', key });
      }
    }
  }
}

function decodeName(header: string | undefined): string {
  try {
    return sanitizeDocumentName(decodeURIComponent(header ?? ''));
  } catch {
    throw new BadRequestException('The document name is not valid.');
  }
}

function encodeHeaderValue(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
}

@ApiTags('Documents')
@ApiCookieAuth()
@ApiHeader({ name: 'X-CSRF-Token', required: false, description: 'Required for mutations. Obtain from login or session.' })
@UseGuards(SessionGuard)
@Controller('documents')
export class DocumentsController {
  constructor(@Inject(DocumentsService) private readonly documents: DocumentsService) {}

  @Get() @ResponseSchema(documentListSchema)
  list(@Req() request: AuthenticatedRequest) { return this.documents.list(request.auth.user.id); }

  @Post() @CreatedResponseSchema(documentSchema)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiConsumes(...documentMimeTypes)
  @ApiBody({ description: 'The raw file bytes.', schema: { type: 'string', format: 'binary' } })
  @ApiHeader({ name: 'X-Document-Name', required: true, description: 'Percent-encoded UTF-8 display name.' })
  @ApiHeader({ name: 'X-Document-Category', required: false, schema: { type: 'string', enum: [...documentCategories] } })
  upload(@Req() request: AuthenticatedRequest) {
    const declaredType = documentMimeTypes.find((type) => request.is(type));
    const body: unknown = request.body;
    if (!declaredType || !Buffer.isBuffer(body)) throw new UnsupportedMediaTypeException('Send a PDF, JPG or PNG file.');
    const category = documentCategorySchema.safeParse(request.get('X-Document-Category') ?? 'OTHER');
    if (!category.success) throw new BadRequestException('Choose a valid category.');
    return this.documents.upload(request.auth.user.id, {
      declaredType, bytes: body, name: decodeName(request.get('X-Document-Name')), category: category.data,
    });
  }

  @Get(':id/content') @ApiProduces(...documentMimeTypes)
  async content(@Req() request: AuthenticatedRequest, @Param('id', new SchemaPipe(documentIdSchema)) id: string, @Res({ passthrough: true }) response: Response) {
    const { document, bytes } = await this.documents.content(request.auth.user.id, id);
    // Always a download with scripting disabled. The web app renders previews from the fetched bytes instead.
    response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return new StreamableFile(bytes, {
      type: document.mimeType,
      length: bytes.length,
      disposition: `attachment; filename="document"; filename*=UTF-8''${encodeHeaderValue(document.name)}`,
    });
  }

  @Patch(':id') @BodySchema(updateDocumentSchema) @ResponseSchema(documentSchema)
  update(@Req() request: AuthenticatedRequest, @Param('id', new SchemaPipe(documentIdSchema)) id: string, @Body(new SchemaPipe(updateDocumentSchema)) input: UpdateDocumentInput) {
    return this.documents.update(request.auth.user.id, id, input);
  }

  @Delete(':id') @ResponseSchema(messageSchema)
  remove(@Req() request: AuthenticatedRequest, @Param('id', new SchemaPipe(documentIdSchema)) id: string) {
    return this.documents.remove(request.auth.user.id, id);
  }
}

@Module({ imports: [AuthModule], controllers: [DocumentsController], providers: [DocumentsService], exports: [DocumentsService] })
export class DocumentsModule {}
