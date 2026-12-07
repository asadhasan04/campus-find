import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../src/lib/jwt.js';

const { mockPrisma } = vi.hoisted(() => {
  const STUDENT_ID = '55555555-5555-4555-8555-555555555555';
  const FINDER_ID = '66666666-6666-4666-8666-666666666666';
  const STAFF_ID = '77777777-7777-4777-8777-777777777777';
  const ITEM_ID = '33333333-3333-4333-8333-333333333333';
  const CLAIM_ID = '88888888-8888-4888-8888-888888888888';

  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: ITEM_ID }]),
    $transaction: vi.fn().mockImplementation(async (fn) => fn(mockPrisma)),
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
      findUnique: vi.fn().mockResolvedValue({
        id: ITEM_ID,
        reportCode: 'FND-261207-ABC123',
        type: 'FOUND',
        status: 'IN_COLLEGE_CUSTODY',
        reporterId: FINDER_ID,
        inCollegeCustody: true,
        isHighValue: true,
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    itemStatusHistory: { create: vi.fn().mockResolvedValue({}) },
    claim: {
      findUnique: vi.fn().mockResolvedValue(null),
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockImplementation(async ({ data }) => ({
        id: CLAIM_ID,
        claimCode: data.claimCode,
        itemId: data.itemId,
        claimantId: data.claimantId,
        status: data.status,
        identifyingDescriptionEncrypted: data.identifyingDescriptionEncrypted,
        createdAt: new Date('2026-12-07T11:00:00Z'),
      })),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    claimStatusHistory: { create: vi.fn().mockResolvedValue({}) },
    custodyRecord: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'cus-1',
        custodyCode: 'CUS-261207-001',
        itemId: ITEM_ID,
        status: 'RELEASE_AUTHORIZED',
        twoPersonRequired: true,
      }),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({}),
    },
    misconductReport: {
      create: vi.fn().mockImplementation(async ({ data }) => ({
        id: 'msc-1',
        reportCode: data.reportCode,
        category: data.category,
        status: 'OPEN',
        createdAt: new Date('2026-12-07T11:05:00Z'),
      })),
    },
    notification: { create: vi.fn().mockResolvedValue({}) },
    auditLog: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    },
  };

  return { mockPrisma, STUDENT_ID, FINDER_ID, STAFF_ID, ITEM_ID, CLAIM_ID };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';
import { approveClaimTransaction } from '../src/modules/claims/claim-transactions.js';
import { handoverItemTransaction } from '../src/modules/custody/custody-transactions.js';

describe('Phase 3 Trust & Recovery API', () => {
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
    mockPrisma.claim.findUnique.mockResolvedValue(null);
    mockPrisma.claim.findFirst.mockResolvedValue(null);
    mockPrisma.claim.count.mockResolvedValue(0);
    mockPrisma.item.findUnique.mockResolvedValue({
      id: '33333333-3333-4333-8333-333333333333',
      reportCode: 'FND-261207-ABC123',
      type: 'FOUND',
      status: 'IN_COLLEGE_CUSTODY',
      reporterId: '66666666-6666-4666-8666-666666666666',
      inCollegeCustody: true,
      isHighValue: true,
    });
  });

  it('encrypts claim evidence at rest and returns 201 on valid claim', async () => {
    const res = await request(app)
      .post('/api/v1/claims')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        itemId: '33333333-3333-4333-8333-333333333333',
        identifyingDescription: 'My initials A.S. are written inside the hidden pocket.',
        ownershipDetails: 'Purchased in August 2025.',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.claimCode).toMatch(/^CLM-/);
    expect(res.body.data.isDisputed).toBe(false);

    const createArg = mockPrisma.claim.create.mock.calls[0][0].data;
    expect(createArg.identifyingDescriptionEncrypted).not.toContain('A.S.');
  });

  it('automatically flags competing claims as DISPUTED', async () => {
    mockPrisma.claim.count.mockResolvedValueOnce(1);

    const res = await request(app)
      .post('/api/v1/claims')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        itemId: '33333333-3333-4333-8333-333333333333',
        identifyingDescription: 'Second claimant describing characteristics of the wallet.',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('DISPUTED');
    expect(res.body.data.isDisputed).toBe(true);
  });

  it('forbids students from approving claims or reading custody register', async () => {
    const claimReviewRes = await request(app)
      .patch('/api/v1/claims/88888888-8888-4888-8888-888888888888')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ status: 'APPROVED', reviewNotes: 'Self approving' });
    expect(claimReviewRes.status).toBe(403);

    const custodyRes = await request(app)
      .get('/api/v1/custody')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(custodyRes.status).toBe(403);
  });

  it('blocks conflicting simultaneous claim approvals in approveClaimTransaction', async () => {
    mockPrisma.claim.findUnique.mockResolvedValueOnce({
      id: '88888888-8888-4888-8888-888888888888',
      claimCode: 'CLM-1',
      itemId: '33333333-3333-4333-8333-333333333333',
      claimantId: '55555555-5555-4555-8555-555555555555',
      status: 'UNDER_REVIEW',
      item: {
        id: '33333333-3333-4333-8333-333333333333',
        status: 'CLAIM_UNDER_REVIEW',
      },
    });
    mockPrisma.claim.findFirst.mockResolvedValueOnce({
      id: '99999999-9999-4999-8999-999999999999',
      status: 'APPROVED',
    });

    await expect(
      approveClaimTransaction({
        claimId: '88888888-8888-4888-8888-888888888888',
        reviewerId: '77777777-7777-4777-8777-777777777777',
        reviewerRole: 'STAFF',
        reviewNotes: 'Attempting conflicting approval',
      })
    ).rejects.toMatchObject({ code: 'CONFLICTING_CLAIM_APPROVAL' });
  });

  it('enforces two-person verification for high-value custody handovers', async () => {
    mockPrisma.claim.findUnique.mockResolvedValueOnce({
      id: '88888888-8888-4888-8888-888888888888',
      claimCode: 'CLM-1',
      itemId: '33333333-3333-4333-8333-333333333333',
      status: 'APPROVED',
      collectionAuthCode: 'AUTH-123456',
      item: {
        id: '33333333-3333-4333-8333-333333333333',
        status: 'VERIFIED',
        isHighValue: true,
      },
    });

    await expect(
      handoverItemTransaction({
        claimId: '88888888-8888-4888-8888-888888888888',
        collectionAuthCode: 'AUTH-123456',
        releasedById: '77777777-7777-4777-8777-777777777777',
        releasedByRole: 'STAFF',
      })
    ).rejects.toMatchObject({ code: 'SECOND_VERIFIER_REQUIRED' });
  });

  it('files misconduct complaints cleanly and restricts claim messaging to participants', async () => {
    const mscRes = await request(app)
      .post('/api/v1/misconduct')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        category: 'REWARD_DEMAND',
        description: 'Finder demanded 500 INR before returning student ID card.',
      });
    expect(mscRes.status).toBe(201);
    expect(mscRes.body.data.reportCode).toMatch(/^MSC-/);

    mockPrisma.claim.findUnique.mockResolvedValueOnce({
      id: '88888888-8888-4888-8888-888888888888',
      claimantId: '11111111-1111-4111-8111-111111111111',
      item: { reporterId: '22222222-2222-4222-8222-222222222222' },
    });

    const msgRes = await request(app)
      .get('/api/v1/claims/88888888-8888-4888-8888-888888888888/messages')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(msgRes.status).toBe(403);

    // Ensure staff token works cleanly on custody list route
    mockPrisma.custodyRecord.findMany = vi.fn().mockResolvedValue([]);
    const staffCustody = await request(app)
      .get('/api/v1/custody')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffCustody.status).toBe(200);
  });
});
