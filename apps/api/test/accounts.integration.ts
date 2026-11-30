import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { z } from 'zod';
import { activitySchema, exportSchema, sessionSchema, type Session } from '@laado/contracts';
import { createApplication } from '../src/app';
import { parseConfig } from '../src/config';

config({ path: resolve('.env'), quiet: true });
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Integration tests require TEST_DATABASE_URL with a database name ending in _test. Never use your application database.');
}
const mailpitUrl = process.env.TEST_MAILPIT_URL ?? `http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT ?? '8029'}`;
const origin = 'http://localhost:5173';
const password = 'a long initial password';
const nextPassword = 'a different long password';
const resetPassword = 'a freshly reset password';
const emails = [`integration-${randomUUID()}@example.test`, `integration-${randomUUID()}@example.test`];
const primaryEmail = emails[0]!;
const secondaryEmail = emails[1]!;
let app: INestApplication;
let db: PrismaClient;
let server: Server;
let primary: Session;
let secondary: Session;
let primaryCookie = '';
let secondaryCookie = '';

function cookie(response: request.Response) {
  const parsed = z.array(z.string()).parse(response.headers['set-cookie']);
  return parsed.map((value) => value.split(';')[0]).join('; ');
}
function post(path: string, body: object) {
  return request(server).post(`/api/v1/${path}`).set('Origin', origin).send(body);
}
function authenticated(method: 'post' | 'patch' | 'delete', path: string, body: object, session = primary, sessionCookie = primaryCookie) {
  return request(server)[method](`/api/v1/${path}`).set('Origin', origin).set('Cookie', sessionCookie).set('X-CSRF-Token', session.csrfToken).send(body);
}
async function emailToken(email: string) {
  const search = await fetch(`${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  if (!search.ok) throw new Error('Mailpit search failed.');
  const messages = z.object({ messages: z.array(z.object({ ID: z.string() })) }).parse(await search.json()).messages;
  const id = messages[0]?.ID;
  if (!id) throw new Error('Expected an account email in Mailpit.');
  const response = await fetch(`${mailpitUrl}/api/v1/message/${id}`);
  if (!response.ok) throw new Error('Mailpit message lookup failed.');
  const text = z.object({ Text: z.string() }).parse(await response.json()).Text;
  const token = /#token=([a-f0-9]{64})/.exec(text)?.[1];
  if (!token) throw new Error('Expected a one-time email link.');
  return token;
}

beforeAll(async () => {
  const require = createRequire(import.meta.url);
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', resolve('apps/api/prisma/schema.prisma')], {
    env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: 'pipe',
  });
  const configuration = parseConfig({
    ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl, APP_ORIGIN: origin,
    CSRF_SECRET: 'integration-only-secret-not-for-production-123456',
  });
  db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  app = await createApplication(configuration);
  server = app.getHttpServer<Server>();
});
afterAll(async () => {
  if (db) {
    // Only this run's generated accounts are removed, even in a shared test database.
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await db.$disconnect();
  }
  if (app) await app.close();
});

describe.sequential('account lifecycle against PostgreSQL and SMTP', () => {
  it('enforces input, origin, content-type and body-size boundaries', async () => {
    await request(server).get('/api/v1/auth/session').expect(401);
    await request(server).post('/api/v1/auth/login').set('Origin', 'https://evil.example').send({ email: primaryEmail, password }).expect(403);
    await request(server).post('/api/v1/auth/login').set('Origin', origin).type('form').send({ email: primaryEmail, password }).expect(415);
    await request(server).post('/api/v1/auth/login').set('Origin', origin).set('Content-Type', 'application/json').send('{').expect(400);
    await post('auth/register', { name: 'Test', email: primaryEmail, password: 'short', timezone: 'UTC' }).expect(400);
    await post('auth/login', { email: primaryEmail, password: 'x'.repeat(17_000) }).expect(413);
  });
  it('requires email verification and issues one-time, hashed tokens', async () => {
    await post('auth/register', { name: 'First user', email: primaryEmail, password, timezone: 'UTC' }).expect(202);
    await post('auth/register', { name: 'Second user', email: secondaryEmail, password, timezone: 'Asia/Kolkata' }).expect(202);
    await post('auth/login', { email: primaryEmail, password }).expect(403);
    const token = await emailToken(primaryEmail);
    const stored = await db.accountToken.findUniqueOrThrow({ where: { tokenHash: createHash('sha256').update(token).digest('hex') } });
    expect(stored.tokenHash).not.toBe(token);
    await post('auth/verify-email', { token }).expect(200);
    await post('auth/verify-email', { token }).expect(400);
    await post('auth/verify-email', { token: await emailToken(secondaryEmail) }).expect(200);
  });
  it('logs in with protected cookies and never returns hashes', async () => {
    const response = await post('auth/login', { email: primaryEmail, password }).expect(200);
    primary = sessionSchema.parse(response.body);
    primaryCookie = cookie(response);
    const cookies = z.array(z.string()).parse(response.headers['set-cookie']).join(';');
    expect(cookies).toMatch(/HttpOnly/);
    expect(cookies).toMatch(/SameSite=Lax/);
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|tokenHash/);
    const other = await post('auth/login', { email: secondaryEmail, password }).expect(200);
    secondary = sessionSchema.parse(other.body);
    secondaryCookie = cookie(other);
    await post('auth/login', { email: primaryEmail, password: 'incorrect' }).expect(401);
  });
  it('rejects forged CSRF, foreign ownership fields, and isolates activity', async () => {
    await post('auth/change-password', { currentPassword: password, newPassword: nextPassword }).set('Cookie', primaryCookie).expect(403);
    await authenticated('patch', 'users/me', { name: 'Wrong owner', timezone: 'UTC', userId: secondary.user.id }).expect(400);
    await authenticated('patch', 'users/me', { name: 'Updated first user', timezone: 'Europe/London' }).expect(200);
    const other = await db.user.findUniqueOrThrow({ where: { id: secondary.user.id } });
    expect(other.name).toBe('Second user');
    const events = await request(server).get('/api/v1/users/me/activity').set('Cookie', secondaryCookie).expect(200);
    expect(activitySchema.parse(events.body).some((event) => event.action === 'PROFILE_UPDATED')).toBe(false);
    await request(server).get(`/api/v1/users/${primary.user.id}`).set('Cookie', secondaryCookie).expect(404);
  });
  it('changes passwords, rotates the current session, and revokes other sessions', async () => {
    const otherLogin = await post('auth/login', { email: primaryEmail, password }).expect(200);
    const oldCookie = primaryCookie;
    await authenticated('post', 'auth/change-password', { currentPassword: 'wrong', newPassword: nextPassword }).expect(401);
    const changed = await authenticated('post', 'auth/change-password', { currentPassword: password, newPassword: nextPassword }).expect(200);
    primary = sessionSchema.parse(changed.body);
    primaryCookie = cookie(changed);
    expect(primaryCookie).not.toBe(oldCookie);
    await request(server).get('/api/v1/auth/session').set('Cookie', oldCookie).expect(401);
    await request(server).get('/api/v1/auth/session').set('Cookie', cookie(otherLogin)).expect(401);
    await request(server).get('/api/v1/auth/session').set('Cookie', primaryCookie).expect(200);
    await post('auth/login', { email: primaryEmail, password }).expect(401);
  });
  it('exports only the current user without credential data and requires reauthentication', async () => {
    await authenticated('post', 'users/me/export', { password: 'incorrect' }).expect(401);
    const result = await authenticated('post', 'users/me/export', { password: nextPassword }).expect(200);
    const data = exportSchema.parse(result.body);
    expect(data.profile.id).toBe(primary.user.id);
    expect(JSON.stringify(data)).not.toContain(secondaryEmail);
    expect(JSON.stringify(data)).not.toMatch(/passwordHash|tokenHash|csrfToken/);
    expect(result.headers['cache-control']).toBe('no-store');
  });
  it('expires reset tokens and makes successful resets single-use, revoking sessions', async () => {
    await post('auth/forgot-password', { email: primaryEmail }).expect(202);
    const expired = await emailToken(primaryEmail);
    await db.accountToken.updateMany({ where: { userId: primary.user.id, type: 'PASSWORD_RESET' }, data: { expiresAt: new Date(0) } });
    await post('auth/reset-password', { token: expired, password: resetPassword }).expect(400);
    await post('auth/forgot-password', { email: primaryEmail }).expect(202);
    const token = await emailToken(primaryEmail);
    await post('auth/reset-password', { token, password: resetPassword }).expect(200);
    await post('auth/reset-password', { token, password: resetPassword }).expect(400);
    await request(server).get('/api/v1/auth/session').set('Cookie', primaryCookie).expect(401);
    await post('auth/login', { email: primaryEmail, password: nextPassword }).expect(401);
    const result = await post('auth/login', { email: primaryEmail, password: resetPassword }).expect(200);
    primary = sessionSchema.parse(result.body);
    primaryCookie = cookie(result);
  });
  it('revokes sessions on logout without affecting another account', async () => {
    await authenticated('post', 'auth/logout', {}, secondary, secondaryCookie).expect(200);
    await request(server).get('/api/v1/auth/session').set('Cookie', secondaryCookie).expect(401);
    await request(server).get('/api/v1/auth/session').set('Cookie', primaryCookie).expect(200);
  });
  it('permanently deletes only the authenticated account and its dependent data', async () => {
    await authenticated('delete', 'users/me', { password: 'incorrect' }).expect(401);
    await authenticated('delete', 'users/me', { password: resetPassword }).expect(200);
    expect(await db.user.findUnique({ where: { id: primary.user.id } })).toBeNull();
    expect(await db.session.count({ where: { userId: primary.user.id } })).toBe(0);
    expect(await db.accountToken.count({ where: { userId: primary.user.id } })).toBe(0);
    expect(await db.auditEvent.count({ where: { userId: primary.user.id } })).toBe(0);
    expect(await db.user.findUnique({ where: { id: secondary.user.id } })).not.toBeNull();
    await request(server).get('/api/v1/auth/session').set('Cookie', primaryCookie).expect(401);
  });
  it('rate limits repeated authentication attempts', async () => {
    let status = 0;
    for (let attempt = 0; attempt < 12 && status !== 429; attempt++) {
      status = (await post('auth/login', { email: primaryEmail, password: 'incorrect' })).status;
    }
    expect(status).toBe(429);
  });
});
