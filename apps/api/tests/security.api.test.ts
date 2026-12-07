import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';
import { resolveUploadRoot, stripExifAndStoreImage } from '../src/lib/storage.js';

const { mockPrisma } = vi.hoisted(() => {
  const STUDENT_ID = '55555555-5555-4555-8555-555555555555';
  const STAFF_ID = '77777777-7777-4777-8777-777777777777';

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    session: {
      findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => {
        if (where.id === 'sess-staff') {
          return {
            id: 'sess-staff',
            userId: STAFF_ID,
            revokedAt: null,
            expiresAt: new Date(Date.now() + 60_000),
            user: {
              id: STAFF_ID,
              email: 'staff@college.edu',
              isRestricted: false,
              role: { name: 'STAFF' },
            },
          };
        }
        return {
          id: 'sess-student',
          userId: STUDENT_ID,
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          user: {
            id: STUDENT_ID,
            email: 'student@college.edu',
            isRestricted: false,
            role: { name: 'STUDENT' },
          },
        };
      }),
    },
    item: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({
        id: '33333333-3333-4333-8333-333333333333',
        reporterId: STUDENT_ID,
      }),
    },
    itemImage: {
      count: vi.fn().mockResolvedValue(0),
    },
    auditLog: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    },
  };
  return { mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';

describe('Phase 6 Cybersecurity & Hardening Suite', () => {
  const app = createApp();
  const studentToken = signAccessToken({
    sub: '55555555-5555-4555-8555-555555555555',
    email: 'student@college.edu',
    role: 'STUDENT',
    sessionId: 'sess-student',
    mfaVerified: false,
  });
  const staffToken = signAccessToken({
    sub: '77777777-7777-4777-8777-777777777777',
    email: 'staff@college.edu',
    role: 'STAFF',
    sessionId: 'sess-staff',
    mfaVerified: true,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sets Helmet security headers on API responses', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
  });

  it('prevents privilege escalation across roles', async () => {
    const staffAdmin = await request(app)
      .get('/api/v1/admin/security')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffAdmin.status).toBe(403);

    const studentRolePatch = await request(app)
      .patch('/api/v1/admin/users/55555555-5555-4555-8555-555555555555/role')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ role: 'SUPER_ADMIN' });
    expect(studentRolePatch.status).toBe(403);
  });

  it('rejects malformed UUIDs and SQLi-like route params with 400 validation errors', async () => {
    const res = await request(app).get("/api/v1/items/1' OR '1'='1");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('blocks path traversal attempts on media endpoints', async () => {
    const res = await request(app).get('/api/v1/media/public/public%2F..%2F..%2F.env');
    expect([400, 403]).toContain(res.status);
  });

  it('rejects non-image malicious file uploads via Multer filter', async () => {
    const res = await request(app)
      .post('/api/v1/items/33333333-3333-4333-8333-333333333333/images')
      .set('Authorization', `Bearer ${studentToken}`)
      .attach('images', Buffer.from('<script>alert(1)</script>'), {
        filename: 'xss.html',
        contentType: 'text/html',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_FILE_TYPE');
  });

  it('strips EXIF metadata when storing uploaded images', async () => {
    const jpegWithExif = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 3,
        background: { r: 37, g: 99, b: 235 },
      },
    })
      .withMetadata({ exif: { IFD0: { Copyright: 'SensitiveCameraOwner' } } })
      .jpeg()
      .toBuffer();

    const stored = await stripExifAndStoreImage({
      buffer: jpegWithExif,
      mimeType: 'image/jpeg',
      visibility: 'PRIVATE_EVIDENCE',
      folder: 'test-security',
    });

    expect(stored.exifStripped).toBe(true);
    expect(stored.publicUrl).toBeNull();
    expect(stored.storageKey.startsWith('private-evidence/')).toBe(true);

    await fs.rm(path.resolve(resolveUploadRoot(), 'private-evidence', 'test-security'), {
      recursive: true,
      force: true,
    });
  });
});
