import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';

const { mockPrisma } = vi.hoisted(() => {
  const sampleCategory = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Wallets and Money',
    slug: 'wallets-and-money',
    description: null,
    isHighValue: true,
    isActive: true,
  };
  const sampleLocation = {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Central Library',
    slug: 'library',
    building: 'Academic Block A',
    zone: 'Central Campus',
    isActive: true,
  };

  const mockItemCreate = vi.fn().mockImplementation(async ({ data }) => ({
    id: '33333333-3333-4333-8333-333333333333',
    reportCode: data.reportCode,
    type: data.type,
    title: data.title,
    description: data.description,
    hiddenIdentifyingEncrypted: data.hiddenIdentifyingEncrypted,
    status: data.status,
    inCollegeCustody: data.inCollegeCustody,
    isHighValue: data.isHighValue,
    contactPreference: data.contactPreference,
    occurredAt: data.occurredAt,
    reportedAt: new Date('2026-12-07T10:00:00Z'),
    category: sampleCategory,
    location: sampleLocation,
    reporter: {
      id: data.reporterId,
      fullName: 'Aarav Sharma',
      department: 'Computer Science',
    },
    images: [],
  }));

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn().mockImplementation(async (fn) => fn(mockPrisma)),
    session: {
      findUnique: vi.fn().mockResolvedValue({
        id: '44444444-4444-4444-8444-444444444444',
        userId: '55555555-5555-4555-8555-555555555555',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        user: {
          id: '55555555-5555-4555-8555-555555555555',
          email: 'aarav@college.edu',
          isRestricted: false,
          role: { name: 'STUDENT' },
        },
      }),
    },
    category: {
      findUnique: vi.fn().mockResolvedValue(sampleCategory),
      findMany: vi.fn().mockResolvedValue([sampleCategory]),
    },
    location: {
      findUnique: vi.fn().mockResolvedValue(sampleLocation),
      findMany: vi.fn().mockResolvedValue([sampleLocation]),
    },
    item: {
      count: vi.fn().mockResolvedValue(1),
      findMany: vi.fn().mockResolvedValue([
        {
          id: '33333333-3333-4333-8333-333333333333',
          reportCode: 'FND-261207-ABC123',
          type: 'FOUND',
          title: 'Black leather wallet',
          description: 'Found near central library reading room',
          hiddenIdentifyingEncrypted: 'iv:tag:secret',
          status: 'AWAITING_DEPOSIT',
          inCollegeCustody: false,
          isHighValue: true,
          contactPreference: 'OFFICE_HANDOVER',
          occurredAt: new Date('2026-12-07T09:00:00Z'),
          reportedAt: new Date('2026-12-07T10:00:00Z'),
          category: sampleCategory,
          location: sampleLocation,
          reporter: {
            id: '66666666-6666-4666-8666-666666666666',
            fullName: 'Priya Verma',
            department: 'Physics',
          },
          images: [
            {
              id: '77777777-7777-4777-8777-777777777777',
              visibility: 'PUBLIC',
              url: 'http://localhost:4000/api/v1/media/public/test.webp',
              thumbnailUrl: 'http://localhost:4000/api/v1/media/public/test.webp',
              sortOrder: 0,
            },
          ],
        },
      ]),
      findUnique: vi.fn().mockResolvedValue(null),
      create: mockItemCreate,
    },
    itemStatusHistory: {
      create: vi.fn().mockResolvedValue({}),
    },
    auditLog: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    },
    notification: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([]),
    },
    platformSetting: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
  };

  return { mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';

describe('Phase 2 Items, Search, Media & Notifications API', () => {
  const app = createApp();
  const studentToken = signAccessToken({
    sub: '55555555-5555-4555-8555-555555555555',
    email: 'aarav@college.edu',
    role: 'STUDENT',
    sessionId: '44444444-4444-4444-8444-444444444444',
    mfaVerified: false,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns sanitized public items without encrypted hidden details', async () => {
    const res = await request(app).get('/api/v1/items');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].hiddenIdentifyingEncrypted).toBeUndefined();
    expect(res.body.meta.total).toBe(1);
  });

  it('requires authentication to submit a lost item report', async () => {
    const res = await request(app).post('/api/v1/items/lost').send({});
    expect(res.status).toBe(401);
  });

  it('creates a lost item report when authenticated', async () => {
    const res = await request(app)
      .post('/api/v1/items/lost')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Black wallet',
        categoryId: '11111111-1111-4111-8111-111111111111',
        locationId: '22222222-2222-4222-8222-222222222222',
        occurredAt: '2026-12-07T08:30:00.000Z',
        description: 'Black wallet lost near the central library stairs.',
        hiddenIdentifyingDetails: 'Contains student transit pass ending 441',
        contactPreference: 'IN_APP_ONLY',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('REPORTED_LOST');
    expect(res.body.data.reportCode).toMatch(/^LST-/);
  });

  it('never sets IN_COLLEGE_CUSTODY on student found-item reports', async () => {
    const res = await request(app)
      .post('/api/v1/items/found')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Silver wristwatch',
        categoryId: '11111111-1111-4111-8111-111111111111',
        locationId: '22222222-2222-4222-8222-222222222222',
        occurredAt: '2026-12-07T09:00:00.000Z',
        description: 'Analog watch found on reading room desk.',
        custodySituation: 'DEPOSITED_AT_OFFICE',
        acceptedConductPolicy: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('AWAITING_DEPOSIT');
    expect(res.body.data.inCollegeCustody).toBe(false);
  });

  it('blocks accessing private evidence via public or tampered signed URLs', async () => {
    const pubAttempt = await request(app).get(
      '/api/v1/media/public/private-evidence%2Fsecret.webp'
    );
    expect(pubAttempt.status).toBe(403);

    const signedAttempt = await request(app).get(
      '/api/v1/media/signed?key=private-evidence/secret.webp&exp=9999999999&sig=bad'
    );
    expect(signedAttempt.status).toBe(403);
  });

  it('requires authentication for notifications', async () => {
    const res = await request(app).get('/api/v1/notifications');
    expect(res.status).toBe(401);
  });
});
