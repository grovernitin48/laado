import { strict as assert } from 'node:assert';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { inspectDocument, sanitizeDocumentName } from './file-validation.ts';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'latin1');

function jpeg(width, height) {
  const frame = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x01, 0x01, 0x11, 0x00]);
  const application = Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), application, frame, Buffer.from([0xff, 0xda, 0x00, 0x02, 0x00, 0xff, 0xd9])]);
}

test('accepts well-formed PDF, PNG and JPEG content', () => {
  assert.deepEqual(inspectDocument(pdf), { ok: true, mimeType: 'application/pdf' });
  assert.deepEqual(inspectDocument(png), { ok: true, mimeType: 'image/png' });
  assert.deepEqual(inspectDocument(jpeg(640, 480)), { ok: true, mimeType: 'image/jpeg' });
});

test('rejects empty input and content that is not a supported type, whatever it is called', () => {
  assert.deepEqual(inspectDocument(Buffer.alloc(0)), { ok: false, reason: 'empty' });
  assert.deepEqual(inspectDocument(Buffer.from('<html><script>alert(1)</script></html>')), { ok: false, reason: 'unsupported' });
  assert.deepEqual(inspectDocument(Buffer.from('MZ\x90\x00 pretending to be a pdf', 'latin1')), { ok: false, reason: 'unsupported' });
});

test('rejects truncated files that only carry a valid signature', () => {
  assert.deepEqual(inspectDocument(Buffer.from('%PDF-1.7\nno end marker', 'latin1')), { ok: false, reason: 'malformed' });
  assert.deepEqual(inspectDocument(png.subarray(0, png.length - 4)), { ok: false, reason: 'malformed' });
  assert.deepEqual(inspectDocument(png.subarray(0, 20)), { ok: false, reason: 'malformed' });
  const complete = jpeg(640, 480);
  assert.deepEqual(inspectDocument(complete.subarray(0, complete.length - 2)), { ok: false, reason: 'malformed' });
  assert.deepEqual(inspectDocument(Buffer.from([0xff, 0xd8, 0xff, 0xd9])), { ok: false, reason: 'malformed' });
});

test('rejects images whose decoded size would be excessive', () => {
  assert.deepEqual(inspectDocument(jpeg(65535, 65535)), { ok: false, reason: 'dimensions' });
  const huge = Buffer.from(png);
  huge.writeUInt32BE(50_000, 16);
  huge.writeUInt32BE(50_000, 20);
  assert.deepEqual(inspectDocument(huge), { ok: false, reason: 'dimensions' });
  assert.deepEqual(inspectDocument(jpeg(0, 480)), { ok: false, reason: 'malformed' });
});

test('reduces file names to a safe display name', () => {
  assert.equal(sanitizeDocumentName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeDocumentName('C:\\Users\\me\\Policy 2026.pdf'), 'Policy 2026.pdf');
  assert.equal(sanitizeDocumentName('invoice\u202Efdp.exe'), 'invoicefdp.exe');
  assert.equal(sanitizeDocumentName('  bill\r\n\tmarch.pdf '), 'bill march.pdf');
  assert.equal(sanitizeDocumentName('बीमा पॉलिसी.pdf'), 'बीमा पॉलिसी.pdf');
  assert.equal(sanitizeDocumentName('..'), 'Untitled document');
  assert.equal(sanitizeDocumentName(''), 'Untitled document');
  assert.equal(Array.from(sanitizeDocumentName('é'.repeat(400))).length, 160);
});
