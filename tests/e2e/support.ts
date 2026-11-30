import { expect, type APIRequestContext } from '@playwright/test';
import { z } from 'zod';

const mailpit = process.env.TEST_MAILPIT_URL ?? `http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT ?? '8029'}`;

export function requireTestDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith('_test')) throw new Error('A dedicated test database is required.');
  return url;
}

/** Reads the newest one-time link token sent to an address from the local Mailpit inbox. */
export async function emailToken(request: APIRequestContext, email: string) {
  const search = await request.get(`${mailpit}/api/v1/search`, { params: { query: `to:${email}` } });
  expect(search.ok()).toBe(true);
  const messages = z.object({ messages: z.array(z.object({ ID: z.string() })) }).parse(await search.json()).messages;
  const id = messages[0]?.ID;
  expect(id).toBeDefined();
  const mail = await request.get(`${mailpit}/api/v1/message/${id}`);
  const text = z.object({ Text: z.string() }).parse(await mail.json()).Text;
  const token = /#token=([a-f0-9]{64})/.exec(text)?.[1];
  expect(token).toBeDefined();
  return token!;
}
