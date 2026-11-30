import { strict as assert } from 'node:assert';
import { Buffer } from 'node:buffer';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { LocalObjectStorage, newObjectKey } from './object-storage.ts';

async function withStorage(run) {
  const root = await mkdtemp(join(tmpdir(), 'laado-storage-test-'));
  try {
    await run(new LocalObjectStorage(root), root);
  } finally {
    await rm(root, { recursive: true });
  }
}

test('stores, reads back and deletes an object, leaving no temporary files', () => withStorage(async (storage, root) => {
  const key = newObjectKey();
  const data = Buffer.from('private bytes');
  await storage.put(key, data);
  assert.deepEqual(await storage.get(key), data);
  assert.deepEqual(await readdir(join(root, key.slice(0, 2))), [key]);
  if (process.platform !== 'win32') assert.equal((await stat(join(root, key.slice(0, 2), key))).mode & 0o777, 0o600);
  await storage.delete(key);
  assert.equal(await storage.get(key), null);
}));

test('treats missing objects as absent and deletion as idempotent', () => withStorage(async (storage) => {
  const key = newObjectKey();
  assert.equal(await storage.get(key), null);
  await storage.delete(key);
  await storage.delete(key);
}));

test('refuses keys that could escape the storage root', () => withStorage(async (storage) => {
  for (const key of ['../../etc/passwd', '..', '', 'a'.repeat(63), `${'a'.repeat(60)}/../x`, 'A'.repeat(64), `${'a'.repeat(64)}\n`]) {
    await assert.rejects(storage.put(key, Buffer.from('x')), /Invalid object key/);
    await assert.rejects(storage.get(key), /Invalid object key/);
    await assert.rejects(storage.delete(key), /Invalid object key/);
  }
}));

test('requires an absolute root and generates distinct well-formed keys', () => {
  assert.throws(() => new LocalObjectStorage('relative/path'), /absolute/);
  const keys = new Set(Array.from({ length: 50 }, newObjectKey));
  assert.equal(keys.size, 50);
  for (const key of keys) assert.match(key, /^[a-f0-9]{64}$/);
});
