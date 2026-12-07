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
    '/items': {
      get: {
        tags: ['Items'],
        summary: 'Search and filter lost & found items with pagination',
        responses: { '200': { description: 'Paginated public item catalogue' } },
      },
    },
    '/items/my': {
      get: {
        tags: ['Items'],
        summary: 'Get authenticated user report history',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'User reports' } },
      },
    },
    '/items/lost': {
      post: {
        tags: ['Items'],
        summary: 'Submit a lost item report and trigger non-blocking matching',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Lost item report created' } },
      },
    },
    '/items/found': {
      post: {
        tags: ['Items'],
        summary: 'Submit a found item report (never marked IN_COLLEGE_CUSTODY until staff confirmation)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Found item report created' } },
      },
    },
    '/items/{id}': {
      get: {
        tags: ['Items'],
        summary: 'View sanitized item details and status timeline',
        responses: { '200': { description: 'Public item details' } },
      },
      delete: {
        tags: ['Items'],
        summary: 'Archive own item report',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Item archived' } },
      },
    },
    '/items/{id}/images': {
      post: {
        tags: ['Items'],
        summary: 'Upload up to 5 EXIF-stripped photographs (PUBLIC or PRIVATE_EVIDENCE)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Images processed and stored' } },
      },
    },
    '/items/{id}/matches': {
      get: {
        tags: ['Matching'],
        summary: 'View rule-based possible matches for an item (owner or staff only)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Candidate matches with verification disclaimer' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List user notifications and unread count',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Notifications list' } },
      },
    },
    '/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark notification as read',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Marked read' } },
      },
    },
    '/notifications/device-tokens': {
      post: {
        tags: ['Notifications'],
        summary: 'Register FCM / APNs / Expo push device token',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Device token registered' } },
      },
      delete: {
        tags: ['Notifications'],
        summary: 'Deactivate push device token on sign out',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Device token deactivated' } },
      },
    },
    '/notifications/preferences': {
      patch: {
        tags: ['Notifications'],
        summary: 'Update non-essential notification preferences',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Preferences updated' } },
      },
    },
    '/media/signed': {
      get: {
        tags: ['Media'],
        summary: 'Fetch private evidence image using HMAC-signed expiring URL',
        responses: { '200': { description: 'Private evidence image bytes' } },
      },
    },
    '/claims': {
      post: {
        tags: ['Claims'],
        summary: 'Submit an ownership claim (auto-flags competing claims as DISPUTED)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Claim submitted' } },
      },
      get: {
        tags: ['Claims'],
        summary: 'List claims for staff/moderator review',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Claims queue' } },
      },
    },
    '/claims/my': {
      get: {
        tags: ['Claims'],
        summary: 'List authenticated user ownership claims',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'User claims' } },
      },
    },
    '/claims/{id}': {
      get: {
        tags: ['Claims'],
        summary: 'Get decrypted claim details and signed evidence URLs (claimant/staff only)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Claim details' } },
      },
      patch: {
        tags: ['Claims'],
        summary: 'Review or transactionally approve a claim (STAFF / SUPER_ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Claim updated' } },
      },
    },
    '/claims/{id}/evidence': {
      post: {
        tags: ['Claims'],
        summary: 'Upload private ownership evidence images',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Private evidence stored' } },
      },
    },
    '/custody': {
      get: {
        tags: ['Custody'],
        summary: 'List official office custody records (STAFF / SUPER_ADMIN)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Custody records' } },
      },
      post: {
        tags: ['Custody'],
        summary: 'Confirm physical receipt of a found item into college custody',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Custody record created' } },
      },
    },
    '/custody/handover': {
      post: {
        tags: ['Custody'],
        summary: 'Record physical handover and mark item RETURNED (enforces two-person verification for high-value items)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Handover completed' } },
      },
    },
    '/claims/{id}/messages': {
      get: {
        tags: ['Messaging'],
        summary: 'List claim-scoped messages',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Messages list' } },
      },
      post: {
        tags: ['Messaging'],
        summary: 'Send a claim-scoped message',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Message sent' } },
      },
    },
    '/misconduct': {
      post: {
        tags: ['Misconduct'],
        summary: 'Report misconduct, reward demands, harassment, or fake submissions',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Misconduct report filed' } },
      },
      get: {
        tags: ['Misconduct'],
        summary: 'Moderator misconduct queue',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Misconduct reports' } },
      },
    },
    '/admin/dashboard': {
      get: {
        tags: ['Admin'],
        summary: 'Live administrative overview counts',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Dashboard metrics' } },
      },
    },
    '/admin/users': {
      get: {
        tags: ['Admin'],
        summary: 'Search and manage college users',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Users list' } },
      },
    },
    '/admin/users/{id}/role': {
      patch: {
        tags: ['Admin'],
        summary: 'Assign user RBAC role (SUPER_ADMIN + MFA)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Role updated' } },
      },
    },
    '/admin/analytics': {
      get: {
        tags: ['Admin'],
        summary: 'Non-PII monthly, category, location, and recovery analytics',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Analytics data' } },
      },
    },
    '/admin/audit-logs': {
      get: {
        tags: ['Admin'],
        summary: 'Paginated immutable-style audit log viewer',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Audit logs' } },
      },
    },
    '/admin/security': {
      get: {
        tags: ['Admin'],
        summary: 'Security monitoring metrics (lockouts, failed logins, token reuse)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Security overview' } },
      },
    },
  },
};
