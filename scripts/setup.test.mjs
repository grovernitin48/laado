import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rmdir, stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('local setup generates private credentials and never overwrites an existing environment', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'laado-setup-test-'));
  const scripts = join(directory, 'scripts');
  const environment = join(directory, '.env');
  const template = join(directory, '.env.example');
  const entry = join(scripts, 'setup.mjs');
  await mkdir(scripts);
  await copyFile(new URL('../.env.example', import.meta.url), template);
  await copyFile(new URL('./setup.mjs', import.meta.url), entry);
  try {
    execFileSync(process.execPath, [entry], { cwd: directory });
    const first = await readFile(environment, 'utf8');
    assert.doesNotMatch(first, /GENERATE_LOCAL_PASSWORD|GENERATE_CSRF_SECRET/);
    const password = /^POSTGRES_PASSWORD=([a-f0-9]{48})$/m.exec(first)?.[1];
    assert.ok(password);
    assert.ok(first.includes(`postgresql://laado:${password}@`));
    assert.match(first, /^CSRF_SECRET=[a-f0-9]{64}$/m);
    if (process.platform !== 'win32') assert.equal((await stat(environment)).mode & 0o777, 0o600);
    execFileSync(process.execPath, [entry], { cwd: directory });
    assert.equal(await readFile(environment, 'utf8'), first);
  } finally {
    for (const path of [environment, template, entry]) {
      try { await unlink(path); }
      catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
      }
    }
    await rmdir(scripts);
    await rmdir(directory);
  }
});
