# CAMPUS FIND — API Test Report

## 1. Automated Unit & Supertest Suites (Vitest)
Command: `npm run test` (with Prisma mocked for isolated unit/route testing)
- **Result:** **Passed — 9 test files, 40/40 tests passed**.
  - `tests/matching.test.ts` (2 tests): Rule-based scoring & threshold checks.
  - `tests/architecture.test.ts` (4 tests): Independent state machines, JSON encryption, signed URL tampering/expiry, audit hash chaining.
  - `tests/crypto.test.ts` (3 tests): Argon2id, AES-256-GCM, TOTP.
  - `tests/auth.api.test.ts` (7 tests): Health, OpenAPI, auth guard, domain whitelist, staff guard, OTP no-leak, 60s cooldown, 5-attempt limit.
  - `tests/items.api.test.ts` (6 tests): Public DTO redaction, lost/found creation, custody-safety invariant, media access guards, notifications guard.
  - `tests/trust-recovery.api.test.ts` (6 tests): Claim encryption, competing claim dispute flagging, RBAC guards, conflicting approval block, two-person handover enforcement, misconduct & messaging access.
  - `tests/admin.api.test.ts` (4 tests): Admin RBAC + MFA enforcement, non-PII analytics, self-demotion guard, misconduct resolution.
  - `tests/notifications.api.test.ts` (2 tests): Device token registration/deactivation, notification preferences.
  - `tests/security.api.test.ts` (6 tests): Helmet headers, privilege escalation, malformed UUID SQLi rejection, path traversal, MIME rejection, EXIF stripping.

## 2. Live Database End-to-End Integration Run (`verify-live-system.ts`)
Executed against live Express server + persistent PGlite PostgreSQL (`127.0.0.1:5432`) with seeded roles, categories, locations, and `constraints-and-audit.sql` applied:
- `GET /api/v1/health` -> `200` (`healthOk: true`)
- `POST /api/v1/auth/register` -> `201`, `emailDeliveryStatus: "NOT_CONFIGURED"`
- `POST /api/v1/auth/resend-verification` (<60s) -> `429` (`OTP_RESEND_COOLDOWN`)
- `POST /api/v1/auth/verify-email` (wrong OTP) -> `400`; (valid controlled test OTP) -> `200`
- `GET /api/v1/admin/dashboard` (Super Admin without MFA) -> `403`; (with TOTP MFA) -> `200`
- `POST /api/v1/items/lost` & `POST /api/v1/items/found` -> `201` (`foundInitialStatus: "AWAITING_DEPOSIT"`, `inCollegeCustody: false`)
- `POST /api/v1/items/:id/images` -> `201`, `GET /api/v1/media/public/...` -> `200`
- `GET /api/v1/items/:id/matches` -> `200` (`matchesGeneratedCount: 1`)
- `POST /api/v1/custody` -> `201` (`CUS-261207-D63AD8`)
- `POST /api/v1/claims` -> `201`; `PATCH /api/v1/claims/:id` (`APPROVED`) -> `200` with `collectionAuthCode`
- `POST /api/v1/custody/handover` (1 verifier on high-value item) -> `400`; (2 distinct staff verifiers) -> `200` (`RETURNED`)
- `POST /api/v1/auth/logout` -> subsequent `GET /api/v1/users/me` -> `401`
