import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  API_BASE_URL: z.string().url().default('http://localhost:4000'),
  WEB_APP_URL: z.string().url().default('http://localhost:3000'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:8081'),
  DATABASE_URL: z
    .string()
    .default('postgresql://campus_find:change_me@localhost:5432/campus_find?schema=public'),
  REDIS_URL: z.string().optional(),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default('dev-only-access-secret-replace-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default('dev-only-refresh-secret-replace-in-production-32chars'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('7d'),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be a 64-char hex string (32 bytes)')
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  MFA_ISSUER: z.string().default('CAMPUS FIND'),
  ALLOWED_EMAIL_DOMAINS: z.string().default('college.edu,campus.edu,student.college.edu'),
  COLLEGE_NAME: z.string().default('Campus Find Partner College'),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().default('CAMPUS FIND <onboarding@resend.dev>'),
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('CAMPUS FIND <noreply@college.edu>'),
  UPLOAD_DIR: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed');
}

const raw = parsed.data;

if (raw.NODE_ENV === 'production') {
  if (
    raw.JWT_ACCESS_SECRET.startsWith('dev-only-') ||
    raw.JWT_REFRESH_SECRET.startsWith('dev-only-') ||
    raw.ENCRYPTION_KEY === '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  ) {
    throw new Error('Production deployment requires non-default cryptographic secrets in environment');
  }
}

export const env = {
  ...raw,
  corsOrigins: raw.CORS_ORIGINS.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  allowedEmailDomains: raw.ALLOWED_EMAIL_DOMAINS.split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
};
