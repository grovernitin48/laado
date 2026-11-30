import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const template = await readFile(new URL('.env.example', root), 'utf8');
const content = template
  .replaceAll('GENERATE_LOCAL_PASSWORD', randomBytes(24).toString('hex'))
  .replaceAll('GENERATE_CSRF_SECRET', randomBytes(32).toString('hex'));
try {
  await writeFile(new URL('.env', root), content, { flag: 'wx', mode: 0o600 });
  console.log('Created .env with random local credentials. Start dependencies with npm run infra:up.');
} catch (error) {
  if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
    console.log('.env already exists; no credentials changed.');
  } else {
    throw error;
  }
}
