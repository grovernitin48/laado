import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { emailToken, requireTestDatabaseUrl } from './support';

const email = `vault-${randomUUID()}@example.test`;
const password = 'a long vault password';
const databaseUrl = requireTestDatabaseUrl();
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

test.afterAll(async () => {
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try { await db.user.deleteMany({ where: { email } }); }
  finally { await db.$disconnect(); }
});

test('upload, list, preview, download and delete a document on desktop/mobile', async ({ page, request, baseURL }) => {
  // Account creation is covered by the accounts spec; here it only prepares a signed-in user.
  const headers = { Origin: baseURL! };
  expect((await request.post('/api/v1/auth/register', { headers, data: { name: 'Vault Test', email, password, timezone: 'UTC' } })).status()).toBe(202);
  expect((await request.post('/api/v1/auth/verify-email', { headers, data: { token: await emailToken(request, email) } })).status()).toBe(200);
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Come on in' }).click();
  await page.getByRole('link', { name: 'Documents', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The important things, in one place.' })).toBeVisible();
  await expect(page.getByText('Nothing here yet. Add your first document above.')).toBeVisible();

  await page.getByRole('button', { name: 'Add to vault' }).click();
  await expect(page.getByText('Choose a file to add.')).toBeVisible();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a document') });
  await expect(page.getByText('Only PDF, JPG and PNG files are supported.')).toBeVisible();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'passport.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByLabel('Document name')).toHaveValue('passport.png');
  await page.getByLabel('Document name').fill('Passport scan');
  await page.getByLabel('Category').selectOption('IDENTITY');
  await page.getByRole('button', { name: 'Add to vault' }).click();
  await expect(page.getByText('“Passport scan” is safely stored.')).toBeVisible();
  const row = page.getByRole('list', { name: 'Your documents' }).getByRole('listitem');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Passport scan');
  await expect(row).toContainText('Identity · PNG');

  await page.getByLabel('Choose a file').setInputFiles({ name: 'passport-copy.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('button', { name: 'Add to vault' }).click();
  await expect(page.getByRole('alert')).toContainText('You have already uploaded this file.');
  await expect(row).toHaveCount(1);

  await row.getByRole('button', { name: 'Preview Passport scan' }).click();
  const preview = page.getByRole('img', { name: 'Preview of Passport scan' });
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  await page.getByRole('button', { name: 'Close preview' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  const download = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download Passport scan' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Passport scan.png');
  expect(Buffer.compare(await readFile(await file.path()), png)).toBe(0);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await row.getByRole('button', { name: 'Delete Passport scan' }).click();
  await row.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByText('Nothing here yet. Add your first document above.')).toBeVisible();
  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page.getByText('You added a document')).toBeVisible();
  await expect(page.getByText('You deleted a document')).toBeVisible();
});
