import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { resolveUploadRoot, verifySignedObjectUrl } from '../../lib/storage.js';
import { AppError } from '../../middleware/errorHandler.js';

export const mediaRouter = Router();

function resolveSafeUploadPath(storageKey: string): string {
  const baseDir = resolveUploadRoot();
  const decodedKey = decodeURIComponent(storageKey);
  const fullPath = path.resolve(baseDir, decodedKey);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new AppError(400, 'INVALID_MEDIA_KEY', 'Invalid media storage key');
  }
  return fullPath;
}

/**
 * Serves public catalogue photographs (always stored under uploads/public/).
 */
mediaRouter.get('/public/:key', async (req, res, next) => {
  try {
    const rawKey = decodeURIComponent(req.params.key);
    if (!rawKey.startsWith('public/')) {
      throw new AppError(403, 'FORBIDDEN', 'Private evidence cannot be served publicly');
    }

    const fullPath = resolveSafeUploadPath(rawKey);
    const data = await fs.readFile(fullPath).catch(() => null);
    if (!data) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Image not found');
    }

    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(data);
  } catch (err) {
    next(err);
  }
});

/**
 * Serves private ownership evidence images only when a valid, unexpired HMAC signature is present.
 */
mediaRouter.get('/signed', async (req, res, next) => {
  try {
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    const exp = Number(req.query.exp);
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

    if (!verifySignedObjectUrl(key, exp, sig)) {
      throw new AppError(403, 'INVALID_OR_EXPIRED_SIGNATURE', 'Signed media URL is invalid or expired');
    }

    const fullPath = resolveSafeUploadPath(key);
    const data = await fs.readFile(fullPath).catch(() => null);
    if (!data) {
      throw new AppError(404, 'MEDIA_NOT_FOUND', 'Evidence file not found');
    }

    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(data);
  } catch (err) {
    next(err);
  }
});
