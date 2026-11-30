import { Body, ConflictException, Controller, Delete, Get, Inject, Injectable, Module, Patch, Post, Req, Res, UseGuards, HttpCode } from '@nestjs/common';
import { ApiCookieAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { activitySchema, exportSchema, messageSchema, profileSchema, reauthenticateSchema, userSchema, type ProfileInput } from '@laado/contracts';
import { DocumentsModule, DocumentsService, publicDocument } from '../documents/documents.module';
import { z } from 'zod';
import { Database } from '../../platform/platform.module';
import { APP_CONFIG, type AppConfig } from '../../config';
import { AuthModule } from '../auth/auth.module';
import { AuthService, publicUser, type AuthContext } from '../auth/auth.service';
import { SessionGuard, setSessionCookie, type AuthenticatedRequest } from '../auth/session.guard';
import { BodySchema, ResponseSchema, SchemaPipe } from '../../common/http';

@Injectable()
export class UsersService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(DocumentsService) private readonly documents: DocumentsService,
  ) {}
  async update(auth: AuthContext, input: ProfileInput) {
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: auth.user.id }, data: input });
      await tx.auditEvent.create({ data: { userId: user.id, action: 'PROFILE_UPDATED' } });
      return publicUser(user);
    });
  }
  async activity(userId: string) {
    const events = await this.db.auditEvent.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, action: true, createdAt: true } });
    return events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() }));
  }
  async export(auth: AuthContext, password: string) {
    await this.auth.checkPassword(auth.user, password);
    return this.db.$transaction(async (tx) => {
      const current = await tx.user.updateMany({ where: { id: auth.user.id, passwordVersion: auth.user.passwordVersion }, data: { updatedAt: new Date() } });
      if (!current.count) throw new ConflictException('Your credentials changed. Please sign in again.');
      await tx.auditEvent.create({ data: { userId: auth.user.id, action: 'ACCOUNT_EXPORTED' } });
      const user = await tx.user.findUniqueOrThrow({ where: { id: auth.user.id } });
      const activity = await tx.auditEvent.findMany({ where: { userId: user.id }, select: { id: true, action: true, createdAt: true }, orderBy: { createdAt: 'asc' } });
      const documents = await tx.document.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } });
      return {
        schemaVersion: 2 as const, exportedAt: new Date().toISOString(), profile: publicUser(user),
        activity: activity.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
        documents: documents.map(publicDocument),
      };
    });
  }
  async delete(auth: AuthContext, password: string) {
    await this.auth.checkPassword(auth.user, password);
    // Remove stored files while the account still exists: a storage failure stops here and can be retried.
    await this.documents.purgeObjects(auth.user.id);
    const remaining = await this.db.$transaction(async (tx) => {
      // The same owner lock uploads take, so an upload racing this deletion is either listed below or rejected.
      const current = await tx.user.updateMany({ where: { id: auth.user.id, passwordVersion: auth.user.passwordVersion }, data: { updatedAt: new Date() } });
      if (current.count !== 1) throw new ConflictException('Your credentials changed. Please sign in again.');
      const documents = await tx.document.findMany({ where: { userId: auth.user.id }, select: { storageKey: true } });
      await tx.user.delete({ where: { id: auth.user.id } });
      return documents.map((document) => document.storageKey);
    });
    await this.documents.discardObjects(remaining);
    return { message: 'Your account, documents and associated data have been deleted.' };
  }
}

@ApiTags('Account')
@ApiCookieAuth()
@ApiHeader({ name: 'X-CSRF-Token', required: false, description: 'Required for mutations. Obtain from login or session.' })
@UseGuards(SessionGuard)
@Controller('users/me')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}
  @Patch() @BodySchema(profileSchema) @ResponseSchema(userSchema)
  update(@Req() request: AuthenticatedRequest, @Body(new SchemaPipe(profileSchema)) input: ProfileInput) { return this.users.update(request.auth, input); }

  @Get('activity') @ResponseSchema(activitySchema)
  activity(@Req() request: AuthenticatedRequest) { return this.users.activity(request.auth.user.id); }

  @Post('export') @HttpCode(200) @BodySchema(reauthenticateSchema) @ResponseSchema(exportSchema)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  export(@Req() request: AuthenticatedRequest, @Body(new SchemaPipe(reauthenticateSchema)) input: z.infer<typeof reauthenticateSchema>) { return this.users.export(request.auth, input.password); }

  @Delete() @BodySchema(reauthenticateSchema) @ResponseSchema(messageSchema)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async delete(@Req() request: AuthenticatedRequest, @Body(new SchemaPipe(reauthenticateSchema)) input: z.infer<typeof reauthenticateSchema>, @Res({ passthrough: true }) response: Response) {
    const result = await this.users.delete(request.auth, input.password);
    setSessionCookie(response, this.config);
    return result;
  }
}

@Module({ imports: [AuthModule, DocumentsModule], controllers: [UsersController], providers: [UsersService] })
export class UsersModule {}
