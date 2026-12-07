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

  it('rejects non-college email domains on registration', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Aarav Sharma',
      email: 'aarav@gmail.com',
      password: 'StrongPassword@123',
      confirmPassword: 'StrongPassword@123',
      department: 'Computer Science',
      course: 'B.Tech',
      yearOfStudy: '3rd Year',
      designation: 'STUDENT',
      acceptedConductPolicy: true,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('DISALLOWED_EMAIL_DOMAIN');
  });

  it('prevents self-registration with STAFF designation', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Office Staff',
      email: 'staff.test@college.edu',
      password: 'StrongPassword@123',
      confirmPassword: 'StrongPassword@123',
      department: 'Administration',
      designation: 'STAFF',
      acceptedConductPolicy: true,
    });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('STAFF_PROVISIONING_REQUIRED');
  });

  it('never leaks OTPs in registration response and reports honest email status', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Test Student',
      email: 'test.student@college.edu',
      password: 'StrongPassword@123',
      confirmPassword: 'StrongPassword@123',
      department: 'Computer Science',
      designation: 'STUDENT',
      acceptedConductPolicy: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.devOtpPreview).toBeUndefined();
    expect(res.body.data.emailDeliveryStatus).toBe('NOT_CONFIGURED');
  });

  it('enforces 60-second resend cooldown and max 5 OTP attempts', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      email: 'student@college.edu',
      emailVerified: false,
      role: { name: 'STUDENT' },
    });
    mockPrisma.verificationToken.findFirst.mockResolvedValueOnce({
      id: 'vt-recent',
      createdAt: new Date(Date.now() - 10_000),
    });

    const cooldownRes = await request(app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'student@college.edu' });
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
      .send({ email: 'student@college.edu', otp: '123456' });
    expect(maxAttemptRes.status).toBe(429);
    expect(maxAttemptRes.body.error.code).toBe('OTP_MAX_ATTEMPTS_EXCEEDED');
  });
});
