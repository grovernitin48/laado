import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import type { IncomingMessage, Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  MAX_DOCUMENT_BYTES, MAX_DOCUMENTS_PER_USER, MAX_STORAGE_BYTES_PER_USER, activitySchema, documentListSchema, documentSchema, exportSchema,
} from '@laado/contracts';
import { origin, signUp, startApplication, type SignedInUser } from './support';

const password = 'a long document password';
const emails = [`documents-${randomUUID()}@example.test`, `documents-${randomUUID()}@example.test`];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const jpeg = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x01, 0xe0, 0x02, 0x80, 0x01, 0x01, 0x11, 0x00,
  0xff, 0xda, 0x00, 0x02, 0x00, 0xff, 0xd9,
]);
// The label makes each PDF's bytes, and therefore its checksum, distinct.
const pdf = (label: string) => Buffer.from(`%PDF-1.7\n% ${label}\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n`, 'latin1');
const policy = pdf('policy');

let app: INestApplication<Server>;
let db: PrismaClient;
let server: Server;
let storageDir: string;
let owner: SignedInUser;
let other: SignedInUser;
let policyId = '';

function mutate(method: 'post' | 'patch' | 'delete', path: string, user: SignedInUser) {
  return request(server)[method](`/api/v1/${path}`).set('Origin', origin).set('Cookie', user.cookie).set('X-CSRF-Token', user.session.csrfToken);
}
function upload(user: SignedInUser, bytes: Buffer, type: string, name: string, category?: string) {
  const pending = mutate('post', 'documents', user).set('Content-Type', type).set('X-Document-Name', encodeURIComponent(name));
  return (category === undefined ? pending : pending.set('X-Document-Category', category)).send(bytes);
}
function read(path: string, user: SignedInUser) {
  return request(server).get(`/api/v1/${path}`).set('Cookie', user.cookie);
}
function download(id: string, user: SignedInUser) {
  // Collect the raw bytes whatever the content type is.
  return read(`documents/${id}/content`, user).buffer(true).parse((response, callback) => {
    const chunks: Buffer[] = [];
    (response as unknown as IncomingMessage).on('data', (chunk: Buffer) => chunks.push(chunk)).on('end', () => callback(null, Buffer.concat(chunks)));
  });
}
async function storedObjects() {
  const entries = await readdir(storageDir, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => entry.name).sort();
}
const randomKey = () => randomBytes(32).toString('hex');

beforeAll(async () => {
  storageDir = await mkdtemp(join(tmpdir(), 'laado-documents-test-'));
  ({ app, db, server } = await startApplication({ STORAGE_DIR: storageDir }));
  owner = await signUp(server, emails[0]!, password, 'Document owner');
  other = await signUp(server, emails[1]!, password, 'Another user');
});
afterAll(async () => {
  if (db) {
    // Only this run's generated accounts are removed, even in a shared test database.
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await db.$disconnect();
  }
  if (app) await app.close();
  if (storageDir) await rm(storageDir, { recursive: true, force: true });
});

// Tests in a file run in order by default; later cases depend on the documents created by earlier ones.
describe('document vault against PostgreSQL and local object storage', () => {
  it('rejects anonymous, cross-origin, forged and wrongly typed uploads before storing anything', async () => {
    await request(server).get('/api/v1/documents').expect(401);
    await request(server).post('/api/v1/documents').set('Origin', origin).set('Content-Type', 'application/pdf').send(policy).expect(401);
    await request(server).post('/api/v1/documents').set('Origin', 'https://evil.example').set('Cookie', owner.cookie)
      .set('X-CSRF-Token', owner.session.csrfToken).set('Content-Type', 'application/pdf').send(policy).expect(403);
    await request(server).post('/api/v1/documents').set('Origin', origin).set('Cookie', owner.cookie)
      .set('Content-Type', 'application/pdf').set('X-Document-Name', 'policy.pdf').send(policy).expect(403);
    await mutate('post', 'documents', owner).set('Content-Type', 'text/html').send('<script>alert(1)</script>').expect(415);
    await mutate('post', 'documents', owner).send({ name: 'policy.pdf' }).expect(415);
    expect(await storedObjects()).toEqual([]);
    expect(await db.document.count({ where: { userId: owner.session.user.id } })).toBe(0);
  });

  it('stores PDF, PNG and JPEG uploads with a sanitized name and category', async () => {
    const created = await upload(owner, policy, 'application/pdf', '../../Home policy 2026.pdf', 'INSURANCE').expect(201);
    const document = documentSchema.parse(created.body);
    policyId = document.id;
    expect(document).toMatchObject({ name: 'Home policy 2026.pdf', mimeType: 'application/pdf', sizeBytes: policy.length, category: 'INSURANCE' });
    expect(JSON.stringify(created.body)).not.toMatch(/storageKey|sha256|userId/);
    const image = documentSchema.parse((await upload(owner, png, 'image/png', 'बीमा पॉलिसी.png').expect(201)).body);
    expect(image).toMatchObject({ name: 'बीमा पॉलिसी.png', mimeType: 'image/png', category: 'OTHER' });
    await upload(owner, jpeg, 'image/jpeg', 'receipt.jpg', 'BILL_INVOICE').expect(201);
    expect(await storedObjects()).toHaveLength(3);
    const stored = await db.document.findUniqueOrThrow({ where: { id: policyId } });
    expect(stored.storageKey).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.storageKey).not.toContain('policy');
  });

  it('rejects invalid metadata, mismatched or damaged content and oversized files without leaving objects behind', async () => {
    await upload(owner, pdf('bad category'), 'application/pdf', 'a.pdf', 'SECRET').expect(400);
    await mutate('post', 'documents', owner).set('Content-Type', 'application/pdf').set('X-Document-Name', '%E0%A4%A').send(pdf('bad name')).expect(400);
    await upload(owner, pdf('declared as image'), 'image/png', 'a.png').expect(415);
    await upload(owner, Buffer.from('%PDF-1.7\nno end marker', 'latin1'), 'application/pdf', 'truncated.pdf').expect(415);
    await upload(owner, Buffer.from('<html><script>alert(1)</script></html>'), 'application/pdf', 'page.pdf').expect(415);
    const oversized = Buffer.concat([pdf('oversized'), Buffer.alloc(MAX_DOCUMENT_BYTES)]);
    await upload(owner, oversized, 'application/pdf', 'huge.pdf').expect(413);
    expect(await storedObjects()).toHaveLength(3);
    expect(await db.document.count({ where: { userId: owner.session.user.id } })).toBe(3);
  });

  it('refuses a duplicate for the same user but never deduplicates across users', async () => {
    const duplicate = await upload(owner, policy, 'application/pdf', 'renamed copy.pdf').expect(409);
    expect(duplicate.body).toMatchObject({ message: 'You have already uploaded this file.' });
    expect(await storedObjects()).toHaveLength(3);
    await upload(other, policy, 'application/pdf', 'their policy.pdf').expect(201);
    expect(await storedObjects()).toHaveLength(4);
  });

  it('lists only the caller\'s documents, newest first', async () => {
    const mine = documentListSchema.parse((await read('documents', owner).expect(200)).body);
    expect(mine.map((document) => document.name)).toEqual(['receipt.jpg', 'बीमा पॉलिसी.png', 'Home policy 2026.pdf']);
    const theirs = documentListSchema.parse((await read('documents', other).expect(200)).body);
    expect(theirs.map((document) => document.name)).toEqual(['their policy.pdf']);
  });

  it('serves original bytes only to the owner, as a sandboxed download', async () => {
    const response = await download(policyId, owner).expect(200);
    expect(Buffer.compare(response.body as Buffer, policy)).toBe(0);
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toContain('attachment');
    expect(response.headers['content-disposition']).toContain("filename*=UTF-8''Home%20policy%202026.pdf");
    expect(response.headers['content-security-policy']).toBe("default-src 'none'; sandbox");
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['cache-control']).toBe('no-store');
    await read(`documents/${policyId}/content`, other).expect(404);
    await request(server).get(`/api/v1/documents/${policyId}/content`).expect(401);
    await read(`documents/${randomUUID()}/content`, owner).expect(404);
    await read('documents/not-a-uuid/content', owner).expect(400);
  });

  it('renames and recategorizes only the owner\'s document with strict input', async () => {
    await mutate('patch', `documents/${policyId}`, other).send({ name: 'taken.pdf' }).expect(404);
    await mutate('patch', `documents/${policyId}`, owner).send({ name: 'x.pdf', userId: other.session.user.id }).expect(400);
    await mutate('patch', `documents/${policyId}`, owner).send({}).expect(400);
    await mutate('patch', `documents/${policyId}`, owner).send({ category: 'SECRET' }).expect(400);
    const updated = await mutate('patch', `documents/${policyId}`, owner).send({ name: ' folder/Home insurance.pdf ', category: 'PROPERTY' }).expect(200);
    expect(documentSchema.parse(updated.body)).toMatchObject({ id: policyId, name: 'Home insurance.pdf', category: 'PROPERTY' });
    const untouched = await db.document.findFirstOrThrow({ where: { userId: other.session.user.id } });
    expect(untouched.name).toBe('their policy.pdf');
  });

  it('enforces the per-user storage and document-count quotas', async () => {
    const userId = other.session.user.id;
    const seed = (sizeBytes: number) => ({ userId, name: 'quota seed', mimeType: 'application/pdf', sizeBytes, sha256: randomKey(), storageKey: randomKey() });
    await db.document.create({ data: seed(MAX_STORAGE_BYTES_PER_USER) });
    await upload(other, pdf('over byte quota'), 'application/pdf', 'more.pdf').expect(413);
    await db.document.deleteMany({ where: { userId, name: 'quota seed' } });
    await db.document.createMany({ data: Array.from({ length: MAX_DOCUMENTS_PER_USER - 1 }, () => seed(1)) });
    await upload(other, pdf('over count quota'), 'application/pdf', 'more.pdf').expect(413);
    await db.document.deleteMany({ where: { userId, name: 'quota seed' } });
    expect(await storedObjects()).toHaveLength(4);
  });

  it('includes document metadata, but no storage details, in the account export and activity', async () => {
    const result = await mutate('post', 'users/me/export', owner).send({ password }).expect(200);
    const data = exportSchema.parse(result.body);
    expect(data.documents.map((document) => document.name)).toEqual(['Home insurance.pdf', 'बीमा पॉलिसी.png', 'receipt.jpg']);
    expect(JSON.stringify(result.body)).not.toMatch(/storageKey|sha256|their policy/);
    const activity = activitySchema.parse((await read('users/me/activity', owner).expect(200)).body);
    expect(activity.filter((event) => event.action === 'DOCUMENT_UPLOADED')).toHaveLength(3);
  });

  it('deletes a document and its stored object for the owner only', async () => {
    const stored = await db.document.findUniqueOrThrow({ where: { id: policyId } });
    await mutate('delete', `documents/${policyId}`, other).send({}).expect(404);
    expect(await storedObjects()).toContain(stored.storageKey);
    await mutate('delete', `documents/${policyId}`, owner).send({}).expect(200);
    expect(await storedObjects()).not.toContain(stored.storageKey);
    expect(await db.document.findUnique({ where: { id: policyId } })).toBeNull();
    await read(`documents/${policyId}/content`, owner).expect(404);
    await mutate('delete', `documents/${policyId}`, owner).send({}).expect(404);
    expect(await db.auditEvent.count({ where: { userId: owner.session.user.id, action: 'DOCUMENT_DELETED' } })).toBe(1);
  });

  it('removes every remaining document and object when the account is deleted, leaving other users intact', async () => {
    const theirs = await db.document.findFirstOrThrow({ where: { userId: other.session.user.id } });
    await mutate('delete', 'users/me', owner).send({ password }).expect(200);
    expect(await db.document.count({ where: { userId: owner.session.user.id } })).toBe(0);
    expect(await storedObjects()).toEqual([theirs.storageKey]);
    const response = await download(theirs.id, other).expect(200);
    expect(Buffer.compare(response.body as Buffer, policy)).toBe(0);
  });
});
