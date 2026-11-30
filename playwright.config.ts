import { defineConfig, devices } from '@playwright/test';
import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve('.env'), quiet: true });
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('Browser tests require TEST_DATABASE_URL with a database name ending in _test.');
}
const environment = {
  DATABASE_URL: databaseUrl,
  APP_ORIGIN: 'http://localhost:5174',
  PORT: '4001',
  NODE_ENV: 'test',
  // Browser-test uploads stay out of the development vault.
  STORAGE_DIR: '.laado-storage-test',
};
export default defineConfig({
  testDir: './tests/e2e',
  globalSetup: './tests/e2e/setup.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5174', trace: 'off', screenshot: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npm run dev -w @laado/api', url: 'http://127.0.0.1:4001/api/v1/health/ready', env: environment, reuseExistingServer: false },
    { command: 'npm run dev -w @laado/web -- --port 5174', url: 'http://localhost:5174', env: environment, reuseExistingServer: false },
  ],
});
