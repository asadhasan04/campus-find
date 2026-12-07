import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';

const { mockPrisma } = vi.hoisted(() => {
  const STUDENT_ID = '55555555-5555-4555-8555-555555555555';
  const MOD_ID = '66666666-6666-4666-8666-666666666666';
  const ADMIN_ID = '99999999-9999-4999-8999-999999999999';

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn().mockImplementation(async (fn) => fn(mockPrisma)),
    session: {
      findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => {
        if (where.id === 'sess-admin') {
          return {
            id: 'sess-admin',
            userId: ADMIN_ID,
            revokedAt: null,
            expiresAt: new Date(Date.now() + 60_000),
            user: {
              id: ADMIN_ID,
              email: 'admin@college.edu',
              isRestricted: false,
              role: { name: 'SUPER_ADMIN' },
            },
          };
        }
        if (where.id === 'sess-mod') {
          return {
            id: 'sess-mod',
            userId: MOD_ID,
            revokedAt: null,
            expiresAt: new Date(Date.now() + 60_000),
            user: {
              id: MOD_ID,
              email: 'mod@college.edu',
              isRestricted: false,
              role: { name: 'MODERATOR' },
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
      count: vi.fn().mockResolvedValue(8),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    user: {
      count: vi.fn().mockResolvedValue(42),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      update: vi.fn().mockResolvedValue({ id: 'u-1', isRestricted: true }),
    },
    role: {
      findUnique: vi.fn().mockResolvedValue({ id: 'role-staff', name: 'STAFF' }),
    },
    item: {
      count: vi.fn().mockResolvedValue(12),
      findMany: vi.fn().mockResolvedValue([
        {
          type: 'LOST',
          status: 'REPORTED_LOST',
          reportedAt: new Date('2026-12-01T10:00:00Z'),
          updatedAt: new Date('2026-12-01T10:00:00Z'),
          category: { name: 'Wallets and Money' },
          location: { name: 'Central Library' },
        },
        {
          type: 'FOUND',
          status: 'RETURNED',
          reportedAt: new Date('2026-12-02T10:00:00Z'),
          updatedAt: new Date('2026-12-02T16:00:00Z'),
          category: { name: 'Wallets and Money' },
          location: { name: 'Central Library' },
        },
      ]),
    },
    claim: {
      count: vi.fn().mockResolvedValue(3),
    },
    misconductReport: {
      count: vi.fn().mockResolvedValue(2),
      findUnique: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        reportCode: 'MSC-261207-001',
        reporterId: STUDENT_ID,
        accusedUserId: '22222222-2222-4222-8222-222222222222',
        status: 'OPEN',
      }),
      update: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        status: 'RESOLVED',
      }),
    },
    notification: { create: vi.fn().mockResolvedValue({}) },
    auditLog: {
      count: vi.fn().mockResolvedValue(5),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    },
  };

  return { mockPrisma, STUDENT_ID, MOD_ID, ADMIN_ID };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';

describe('Phase 4 Administration, Analytics & Security API', () => {
  const app = createApp();
  const studentToken = signAccessToken({
    sub: '55555555-5555-4555-8555-555555555555',
    email: 'student@college.edu',
    role: 'STUDENT',
    sessionId: 'sess-student',
    mfaVerified: false,
  });
  const modToken = signAccessToken({
    sub: '66666666-6666-4666-8666-666666666666',
    email: 'mod@college.edu',
    role: 'MODERATOR',
    sessionId: 'sess-mod',
    mfaVerified: true,
  });
  const adminNoMfaToken = signAccessToken({
    sub: '99999999-9999-4999-8999-999999999999',
    email: 'admin@college.edu',
    role: 'SUPER_ADMIN',
    sessionId: 'sess-admin',
    mfaVerified: false,
  });
  const adminMfaToken = signAccessToken({
    sub: '99999999-9999-4999-8999-999999999999',
    email: 'admin@college.edu',
    role: 'SUPER_ADMIN',
    sessionId: 'sess-admin',
    mfaVerified: true,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks students from administrative dashboard and requires MFA for SUPER_ADMIN', async () => {
    const studentRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentRes.status).toBe(403);

    const noMfaRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminNoMfaToken}`);
    expect(noMfaRes.status).toBe(403);
    expect(noMfaRes.body.error.code).toBe('MFA_REQUIRED');

    const okRes = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminMfaToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.totalUsers).toBe(42);
  });

  it('returns non-PII analytics aggregates with recovery timing', async () => {
    const res = await request(app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${adminMfaToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalRecovered).toBe(1);
    expect(res.body.data.averageRecoveryHours).toBe(6);
    expect(res.body.data.topCategories[0]).toEqual({ name: 'Wallets and Money', count: 1 });
    expect(JSON.stringify(res.body.data)).not.toContain('@college.edu');
  });

  it('prevents SUPER_ADMIN self-demotion and serves security monitoring', async () => {
    const demoteRes = await request(app)
      .patch('/api/v1/admin/users/99999999-9999-4999-8999-999999999999/role')
      .set('Authorization', `Bearer ${adminMfaToken}`)
      .send({ role: 'STUDENT' });

    expect(demoteRes.status).toBe(400);
    expect(demoteRes.body.error.code).toBe('SELF_DEMOTION_FORBIDDEN');

    const secRes = await request(app)
      .get('/api/v1/admin/security')
      .set('Authorization', `Bearer ${adminMfaToken}`);
    expect(secRes.status).toBe(200);
    expect(secRes.body.data.failedLogins24h).toBe(5);
  });

  it('allows moderators to resolve misconduct reports and restrict accused accounts', async () => {
    const res = await request(app)
      .patch('/api/v1/misconduct/11111111-1111-4111-8111-111111111111')
      .set('Authorization', `Bearer ${modToken}`)
      .send({
        status: 'RESOLVED',
        moderatorNotes: 'Verified demand for payment in claim messages.',
        resolution: 'Account restricted per college policy.',
        restrictAccusedUser: true,
      });

    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledTimes(1);
  });
});
