import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { env } from '../config/env.js';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

export function resolveUploadRoot(): string {
  if (env.UPLOAD_DIR) {
    return path.resolve(env.UPLOAD_DIR);
  }
  return path.resolve(MODULE_DIR, '../../uploads');
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export interface StoredImageResult {
  storageKey: string;
  visibility: 'PUBLIC' | 'PRIVATE_EVIDENCE';
  publicUrl: string | null;
  mimeType: string;
  sizeBytes: number;
  exifStripped: true;
}

/**
 * Strips all EXIF/GPS metadata via Sharp and stores public vs private images separately.
 * Private evidence images never receive permanent public URLs and must be accessed via short-lived signed URLs.
 */
export async function stripExifAndStoreImage(params: {
  buffer: Buffer;
  mimeType: string;
  visibility: 'PUBLIC' | 'PRIVATE_EVIDENCE';
  folder: string;
}): Promise<StoredImageResult> {
  if (!ALLOWED_IMAGE_MIMES.has(params.mimeType)) {
    throw new Error('Unsupported image MIME type. Allowed: JPEG, PNG, WebP.');
  }

  // Re-encode with sharp.rotate() (auto-orient) without .withMetadata() to strip all EXIF/GPS tags
  const cleanedBuffer = await sharp(params.buffer)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();

  const fileName = `${crypto.randomUUID()}.webp`;
  const scope = params.visibility === 'PUBLIC' ? 'public' : 'private-evidence';
  const storageKey = `${scope}/${params.folder}/${fileName}`;

  const baseDir = resolveUploadRoot();
  const fullPath = path.resolve(baseDir, storageKey);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path');
  }

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, cleanedBuffer);

  return {
    storageKey,
    visibility: params.visibility,
    publicUrl:
      params.visibility === 'PUBLIC'
        ? `${env.API_BASE_URL}/api/v1/media/public/${encodeURIComponent(storageKey)}`
        : null,
    mimeType: 'image/webp',
    sizeBytes: cleanedBuffer.byteLength,
    exifStripped: true,
  };
}

/**
 * Generates an HMAC-SHA256 expiring signed URL for private evidence object keys.
 */
export function createSignedObjectUrl(
  storageKey: string,
  expiresInSeconds = 300
): string {
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const signature = signStoragePayload(storageKey, expiresAt);
  const query = new URLSearchParams({
    key: storageKey,
    exp: String(expiresAt),
    sig: signature,
  });
  return `${env.API_BASE_URL}/api/v1/media/signed?${query.toString()}`;
}

export function verifySignedObjectUrl(
  storageKey: string,
  expiresAtUnix: number,
  signature: string
): boolean {
  if (!storageKey || !Number.isFinite(expiresAtUnix) || !signature) return false;
  if (Math.floor(Date.now() / 1000) > expiresAtUnix) return false;

  const expected = signStoragePayload(storageKey, expiresAtUnix);
  const expectedBuf = Buffer.from(expected, 'hex');
  const providedBuf = Buffer.from(signature, 'hex');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function signStoragePayload(storageKey: string, expiresAtUnix: number): string {
  return crypto
    .createHmac('sha256', env.ENCRYPTION_KEY)
    .update(`${storageKey}:${expiresAtUnix}`)
    .digest('hex');
}
