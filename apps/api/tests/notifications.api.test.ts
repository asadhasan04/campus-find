import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';

const { mockPrisma } = vi.hoisted(() => {
  const STUDENT_ID = '55555555-5555-4555-8555-555555555555';
  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    session: {
      findUnique: vi.fn().mockResolvedValue({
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
      }),
    },
    deviceToken: {
      upsert: vi.fn().mockResolvedValue({
        id: 'dt-1',
        platform: 'ios',
        isActive: true,
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ notificationPrefs: null }),
      update: vi.fn().mockResolvedValue({}),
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

describe('Phase 5 Mobile Push Token & Preferences API', () => {
  const app = createApp();
  const studentToken = signAccessToken({
    sub: '55555555-5555-4555-8555-555555555555',
    email: 'student@college.edu',
    role: 'STUDENT',
    sessionId: 'sess-student',
    mfaVerified: false,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('registers and deactivates mobile device push tokens', async () => {
    const reg = await request(app)
      .post('/api/v1/notifications/device-tokens')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ platform: 'ios', token: 'apns-device-token-1234567890' });

    expect(reg.status).toBe(201);
    expect(reg.body.data.platform).toBe('ios');

    const del = await request(app)
      .delete('/api/v1/notifications/device-tokens')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ token: 'apns-device-token-1234567890' });

    expect(del.status).toBe(200);
    expect(del.body.data.unregistered).toBe(true);
  });

  it('updates non-essential notification preferences', async () => {
    const res = await request(app)
      .patch('/api/v1/notifications/preferences')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ announcements: false });

    expect(res.status).toBe(200);
    expect(res.body.data.announcements).toBe(false);
    expect(res.body.data.possibleMatches).toBe(true);
  });
});
