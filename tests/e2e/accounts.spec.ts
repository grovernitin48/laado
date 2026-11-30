import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

const email = `browser-${randomUUID()}@example.test`;
const initialPassword = 'a long browser password';
const newPassword = 'a newly changed browser password';
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) throw new Error('A dedicated test database is required.');

test.afterAll(async () => {
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try { await db.user.deleteMany({ where: { email } }); }
  finally { await db.$disconnect(); }
});

test('register, verify, sign in, change password, export and delete on desktop/mobile', async ({ page, request }) => {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Browser Test');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page.getByRole('button', { name: 'Create my space' }).click();
  await expect(page.getByText('Use at least 12 characters.')).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(initialPassword);
  await page.getByRole('button', { name: 'Create my space' }).click();
  await expect(page.getByRole('heading', { name: 'Check your inbox.' })).toBeVisible();

  const mailpit = process.env.TEST_MAILPIT_URL ?? `http://127.0.0.1:${process.env.MAILPIT_HTTP_PORT ?? '8029'}`;
  const search = await request.get(`${mailpit}/api/v1/search`, { params: { query: `to:${email}` } });
  expect(search.ok()).toBe(true);
  const messages = z.object({ messages: z.array(z.object({ ID: z.string() })) }).parse(await search.json()).messages;
  const id = messages[0]?.ID;
  expect(id).toBeDefined();
  const mail = await request.get(`${mailpit}/api/v1/message/${id}`);
  const text = z.object({ Text: z.string() }).parse(await mail.json()).Text;
  const token = /#token=([a-f0-9]{64})/.exec(text)?.[1];
  expect(token).toBeDefined();
  await page.goto(`/verify-email#token=${token}`);
  await page.getByRole('button', { name: 'Verify my email' }).click();
  await expect(page.getByRole('status')).toContainText('Email verified');
  await expect(page).toHaveURL(/\/verify-email$/);
  await page.getByRole('link', { name: 'Continue to sign in' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(initialPassword);
  await page.getByRole('button', { name: 'Come on in' }).click();
  await expect(page.getByRole('heading', { name: 'A little more clarity, Browser.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Documents Soon' })).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Account & privacy', exact: true }).click();
  await page.getByLabel('Current password', { exact: true }).fill(initialPassword);
  await page.getByLabel('New password', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed. Your other sessions have been signed out.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(initialPassword);
  await page.getByRole('button', { name: 'Come on in' }).click();
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');
  await page.getByLabel('Password', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Come on in' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole('link', { name: 'Account & privacy', exact: true }).click();
  await page.getByRole('button', { name: 'Export data' }).click();
  await page.getByLabel('Confirm with your current password').fill(newPassword);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data' }).click();
  expect((await download).suggestedFilename()).toBe('laado-account-export.json');
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await page.getByLabel('Confirm with your current password').fill(newPassword);
  await page.getByLabel('I understand my account will be permanently deleted.').check();
  await page.getByRole('button', { name: 'Permanently delete account' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
