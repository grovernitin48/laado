import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith('_test')) throw new Error('Refusing to migrate a non-test database.');
  // Playwright loads this file as CommonJS, where import.meta is unavailable; resolve from the repository root instead.
  const require = createRequire(resolve('package.json'));
  execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', resolve('apps/api/prisma/schema.prisma')], {
    env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe',
  });
}
