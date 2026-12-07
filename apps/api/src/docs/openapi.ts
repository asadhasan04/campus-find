import { env } from '../config/env.js';

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'CAMPUS FIND API',
    version: '0.1.0',
    description:
      'Centralized REST API for CAMPUS FIND — College Lost & Found Management System serving Web, Android, and iOS clients.',
  },
  servers: [
    {
      url: `${env.API_BASE_URL}/api/v1`,
      description: 'Primary API v1 endpoint',
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'API & Database readiness probe',
        responses: {
          '200': { description: 'Service healthy' },
        },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Authentication'],
        summary: 'Register a verified college account (Student or Faculty)',
        responses: {
          '201': { description: 'Account created and verification OTP issued' },
          '400': { description: 'Validation error or disallowed email domain' },
          '409': { description: 'Email already registered' },
        },
      },
    },
    '/auth/verify-email': {
      post: {
        tags: ['Authentication'],
        summary: 'Verify college email address using 6-digit OTP',
        responses: {
          '200': { description: 'Email verified' },
          '400': { description: 'Invalid or expired OTP' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Authentication'],
        summary: 'Authenticate and obtain access + refresh session tokens',
        responses: {
          '200': { description: 'Authenticated successfully' },
          '401': { description: 'Invalid credentials or MFA code' },
          '423': { description: 'Account temporarily locked due to failed attempts' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentication'],
        summary: 'Rotate refresh token and issue a fresh access token',
        responses: {
          '200': { description: 'Tokens rotated' },
          '401': { description: 'Invalid or revoked refresh token' },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Authentication'],
        summary: 'Revoke active session and clear session cookies',
        security: [{ BearerAuth: [] }],
        responses: {
          '200': { description: 'Logged out' },
        },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Authentication'],
        summary: 'Request a password reset code',
        responses: { '200': { description: 'Reset instructions sent if account exists' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Authentication'],
        summary: 'Reset password and revoke all existing sessions',
        responses: { '200': { description: 'Password updated' } },
      },
    },
    '/auth/mfa/setup': {
      post: {
        tags: ['Authentication'],
        summary: 'Generate TOTP MFA secret and otpauth URI',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'MFA setup initialized' } },
      },
    },
    '/auth/mfa/verify': {
      post: {
        tags: ['Authentication'],
        summary: 'Confirm TOTP code to enable MFA on account',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'MFA enabled' } },
      },
    },
    '/users/me': {
      get: {
        tags: ['Users'],
        summary: 'Get authenticated user profile',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Current user profile' } },
      },
      patch: {
        tags: ['Users'],
        summary: 'Update editable profile fields',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Profile updated' } },
      },
    },
    '/taxonomy/categories': {
      get: {
        tags: ['Taxonomy'],
        summary: 'List active item categories',
        responses: { '200': { description: 'Categories list' } },
      },
    },
    '/taxonomy/locations': {
      get: {
        tags: ['Taxonomy'],
        summary: 'List active campus locations',
        responses: { '200': { description: 'Locations list' } },
      },
    },
  },
};
