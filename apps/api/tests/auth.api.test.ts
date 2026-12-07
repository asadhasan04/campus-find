import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/prisma.js', () => {
  const mockPrisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    role: {
      findUnique: vi.fn().mockResolvedValue({ id: 'role-student-uuid', name: 'STUDENT' }),
    },
    session: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({}),
    },
    category: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    location: {
      findMany: vi.fn().mockResolvedValue([]),
    },
  };
  return { prisma: mockPrisma };
});

import { createApp } from '../src/app.js';

describe('CAMPUS FIND API core routes & security guards', () => {
  const app = createApp();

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
});
