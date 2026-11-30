import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { Server } from 'node:http';
import { config } from 'dotenv';
import { PrismaClient } from '@prisma/client';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { z } from 'zod';
import { sessionSchema, type Session } from '@laado/contracts';
import { createApplication } from '../src/app';
import { parseConfig } from '../src/config';

config({ path: resolve('.env'), quiet: true });
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Integration tests require TEST_DATABASE_URL with a database name ending in _test. Never use your application database.');
}
const mailpitUrl = process.env.TEST_MAILPIT_URL ?? `http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT ?? '8029'}`;
export const origin = 'http://localhost:5173';

export interface TestApplication { app: INestApplication<Server>; db: PrismaClient; server: Server }
export interface SignedInUser { session: Session; cookie: string }

/** Migrates the dedicated test database and starts the API in-process. */
export async function startApplication(overrides: Record<string, string> = {}): Promise<TestApplication> {
  const require = createRequire(import.meta.url);
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', resolve('apps/api/prisma/schema.prisma')], {
    env: { ...process.env, DATABASE_URL: databaseUrl }, stdio: 'pipe',
  });
  const configuration = parseConfig({
    ...process.env, NODE_ENV: 'test', DATABASE_URL: databaseUrl, APP_ORIGIN: origin,
    CSRF_SECRET: 'integration-only-secret-not-for-production-123456', ...overrides,
  });
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  const app: INestApplication<Server> = await createApplication(configuration);
  return { app, db, server: app.getHttpServer() };
}

export function sessionCookie(response: request.Response) {
  const parsed = z.array(z.string()).parse(response.headers['set-cookie']);
  return parsed.map((value) => value.split(';')[0]).join('; ');
}

/** Reads the newest one-time link token sent to an address from the local Mailpit inbox. */
export async function emailToken(email: string) {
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

/** Registers, verifies and signs in a fresh account. */
export async function signUp(server: Server, email: string, password: string, name: string): Promise<SignedInUser> {
  const post = (path: string, body: object) => request(server).post(`/api/v1/${path}`).set('Origin', origin).send(body);
  await post('auth/register', { name, email, password, timezone: 'UTC' }).expect(202);
  await post('auth/verify-email', { token: await emailToken(email) }).expect(200);
  const response = await post('auth/login', { email, password }).expect(200);
  return { session: sessionSchema.parse(response.body), cookie: sessionCookie(response) };
}
