import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockPrisma } = vi.hoisted(() => {
  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: vi.fn().mockImplementation(async (fn) => {
      if (typeof fn === 'function') return fn(mockPrisma);
      return Promise.all(fn);
    }),
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation(async ({ data }) => ({
        id: 'user-new-uuid',
        fullName: data.fullName,
        email: data.email,
        department: data.department,
        course: data.course,
        yearOfStudy: data.yearOfStudy,
        designation: data.designation,
        emailVerified: false,
        mfaEnabled: false,
        isRestricted: false,
        createdAt: new Date('2026-12-07T12:00:00Z'),
        role: { name: 'STUDENT' },
      })),
    },
    role: {
      findUnique: vi.fn().mockResolvedValue({ id: 'role-student-uuid', name: 'STUDENT' }),
    },
    session: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    verificationToken: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'vt-1' }),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    emailDeliveryLog: {
      create: vi.fn().mockResolvedValue({ id: 'edl-1' }),
      update: vi.fn().mockResolvedValue({}),
    },
    auditLog: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({}),
    },
    category: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    location: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  };
  return { mockPrisma };
});

vi.mock('../src/lib/prisma.js', () => ({ prisma: mockPrisma }));

import { createApp } from '../src/app.js';

describe('CAMPUS FIND API core routes, OTP & security guards', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.verificationToken.findFirst.mockResolvedValue(null);
  });

  it('returns readiness status on GET /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('campus-find-api');
  });

  it('serves OpenAPI JSON specification', async () => {
    const res = await request(app).get('/api/docs.json');
    expect(res.status).toBe(200);
    expect(res.body.info.title).toBe('CAMPUS FIND API');
  });

  it('blocks unauthenticated access to GET /api/v1/users/me', async () => {
    const res = await request(app).get('/api/v1/users/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects non-RNSIT email domains (including gmail.com and college.edu) on registration', async () => {
    for (const badEmail of ['aarav@gmail.com', 'student@college.edu']) {
      const res = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Aarav Sharma',
        email: badEmail,
        password: 'password123',
        confirmPassword: 'password123',
        department: 'Computer Science',
        course: 'B.Tech',
        yearOfStudy: '3rd Year',
        designation: 'STUDENT',
        acceptedConductPolicy: true,
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('prevents self-registration with STAFF designation even with @rnsit.ac.in email', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Office Staff',
      email: 'staff.test@rnsit.ac.in',
      password: 'password123',
      confirmPassword: 'password123',
      department: 'Administration',
      designation: 'STAFF',
      acceptedConductPolicy: true,
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('STAFF_PROVISIONING_REQUIRED');
  });

  it('accepts 6-character and longer passwords for @rnsit.ac.in registration, normalizes case/whitespace, and rejects < 6 chars', async () => {
    const shortRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Short Pass',
      email: 'short@rnsit.ac.in',
      password: '12345',
      confirmPassword: '12345',
      department: 'Computer Science',
      designation: 'STUDENT',
      acceptedConductPolicy: true,
    });
    expect(shortRes.status).toBe(400);

    const exact6Res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Six Char Student',
      email: '  Student6@RNSIT.AC.IN  ',
      password: 'abc123',
      confirmPassword: 'abc123',
      department: 'Computer Science',
      designation: 'STUDENT',
      acceptedConductPolicy: true,
    });
    expect(exact6Res.status).toBe(201);
    expect(exact6Res.body.data.user.email).toBe('student6@rnsit.ac.in');
    expect(exact6Res.body.data.devOtpPreview).toBeUndefined();
    expect(exact6Res.body.data.emailDeliveryStatus).toBe('NOT_CONFIGURED');

    const longRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Long Pass Student',
      email: 'student.long@rnsit.ac.in',
      password: 'VeryLongCampusPassword2026WithoutTruncation',
      confirmPassword: 'VeryLongCampusPassword2026WithoutTruncation',
      department: 'Computer Science',
      designation: 'STUDENT',
      acceptedConductPolicy: true,
    });
    expect(longRes.status).toBe(201);
  });

  it('enforces 60-second resend cooldown and max 5 OTP attempts', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      email: 'student@rnsit.ac.in',
      emailVerified: false,
      role: { name: 'STUDENT' },
    });
    mockPrisma.verificationToken.findFirst.mockResolvedValueOnce({
      id: 'vt-recent',
      createdAt: new Date(Date.now() - 10_000),
    });

    const cooldownRes = await request(app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'student@rnsit.ac.in' });
    expect(cooldownRes.status).toBe(429);
    expect(cooldownRes.body.error.code).toBe('OTP_RESEND_COOLDOWN');

    mockPrisma.verificationToken.findFirst.mockResolvedValueOnce({
      id: 'vt-locked',
      attemptCount: 5,
      tokenHash: 'hash',
      expiresAt: new Date(Date.now() + 60_000),
    });

    const maxAttemptRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ email: 'student@rnsit.ac.in', otp: '123456' });
    expect(maxAttemptRes.status).toBe(429);
    expect(maxAttemptRes.body.error.code).toBe('OTP_MAX_ATTEMPTS_EXCEEDED');
  });
});
