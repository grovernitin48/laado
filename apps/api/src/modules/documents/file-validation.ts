// Dependency-free on purpose: this file must stay runnable by `node --test` without installed packages.

export type DetectedMimeType = 'application/pdf' | 'image/jpeg' | 'image/png';
export type Inspection =
  | { ok: true; mimeType: DetectedMimeType }
  | { ok: false; reason: 'empty' | 'unsupported' | 'malformed' | 'dimensions' };

// Decoding an image costs memory proportional to its pixels, not its file size.
export const MAX_IMAGE_PIXELS = 100_000_000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_END = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
const JPEG_END = Buffer.from([0xff, 0xd9]);
const malformed: Inspection = { ok: false, reason: 'malformed' };

function checkPixels(width: number, height: number, mimeType: DetectedMimeType): Inspection {
  if (width === 0 || height === 0) return malformed;
  return width * height > MAX_IMAGE_PIXELS ? { ok: false, reason: 'dimensions' } : { ok: true, mimeType };
}

function inspectPng(bytes: Buffer): Inspection {
  // Signature (8 bytes), then an IHDR chunk carrying 13 bytes of header data, ending with an IEND chunk.
  if (bytes.length < 45 || bytes.readUInt32BE(8) !== 13 || bytes.toString('latin1', 12, 16) !== 'IHDR') return malformed;
  if (!bytes.subarray(bytes.length - PNG_END.length).equals(PNG_END)) return malformed;
  return checkPixels(bytes.readUInt32BE(16), bytes.readUInt32BE(20), 'image/png');
}

function inspectJpeg(bytes: Buffer): Inspection {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return malformed;
    const marker = bytes[offset + 1] ?? 0;
    if (marker === 0xff) { offset += 1; continue; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) { offset += 2; continue; }
    if (marker === 0xda || marker === 0xd9) return malformed;
    const length = bytes.readUInt16BE(offset + 2);
    if (length < 2) return malformed;
    const isFrameHeader = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrameHeader) {
      if (length < 8 || offset + 9 > bytes.length) return malformed;
      if (bytes.lastIndexOf(JPEG_END) < offset + 2 + length) return malformed;
      return checkPixels(bytes.readUInt16BE(offset + 7), bytes.readUInt16BE(offset + 5), 'image/jpeg');
    }
    offset += 2 + length;
  }
  return malformed;
}

/** Decides the type from the bytes themselves; file names and browser-declared types are never trusted. */
export function inspectDocument(bytes: Buffer): Inspection {
  if (bytes.length === 0) return { ok: false, reason: 'empty' };
  if (bytes.toString('latin1', 0, 5) === '%PDF-') {
    const tail = bytes.toString('latin1', Math.max(0, bytes.length - 1024));
    return tail.includes('%%EOF') ? { ok: true, mimeType: 'application/pdf' } : malformed;
  }
  if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return inspectPng(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return inspectJpeg(bytes);
  return { ok: false, reason: 'unsupported' };
}

export const MAX_DOCUMENT_NAME_LENGTH = 160;

/** Produces a display name only. It is never used to build a storage path. */
export function sanitizeDocumentName(raw: string): string {
  const base = raw.normalize('NFC').split(/[\\/]/).pop() ?? '';
  const cleaned = base
    // Collapse first: tabs and newlines are control characters, but they separate words.
    .replace(/\s+/g, ' ')
    // Remaining control characters, and direction overrides that can disguise a file extension.
    .replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '')
    .trim();
  const limited = Array.from(cleaned).slice(0, MAX_DOCUMENT_NAME_LENGTH).join('').trim();
  return limited === '' || /^\.+$/.test(limited) ? 'Untitled document' : limited;
}
