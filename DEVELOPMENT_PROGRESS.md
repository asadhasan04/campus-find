# CAMPUS FIND — Development Progress

**Tagline:** One Campus. One Platform. Every Lost Item Has a Chance to Be Found.

## Current Phase
- **Final Production Audit** — Completed (Honest status & blockers documented in `FINAL_AUDIT_REPORT.md`)

## Completed Features (Phases 1–6 & Audit Hardening)
1. **Monorepo & Shared Contracts**
   - Configured npm workspaces across `apps/api`, `apps/web`, `apps/mobile`, and `packages/*`.
   - `@campus-find/types`: Shared DTOs, RBAC roles, and independent state machines for `ItemStatus`, `ClaimStatus`, and `CustodyStatus`.
   - `@campus-find/validation`: Shared Zod validation schemas for registration, login/MFA, email verification, password reset, item reporting, claims, custody, and misconduct.
   - `@campus-find/shared`: Independent state transition guards (`canTransitionItemStatus`, `canTransitionClaimStatus`, `canTransitionCustodyStatus`), rule-based weighted matching engine, college email domain checker, and policy constants.
   - `@campus-find/design-system`: Centralized visual tokens (`#2563EB`, `#1F2937`, `#6B7280`, `#FFFFFF`, `#F3F4F6`, `#E5E7EB`, semantic status styles).
2. **PostgreSQL & Prisma Database Schema**
   - Normalized 16-table schema in `apps/api/prisma/schema.prisma` (`roles`, `users`, `sessions`, `verification_tokens`, `categories`, `locations`, `items`, `item_images`, `item_status_history`, `matches`, `claims`, `claim_status_history`, `custody_records`, `notifications`, `device_tokens`, `misconduct_reports`, `messages`, `audit_logs`, `platform_settings`).
   - AES-256-GCM encryption at rest for MFA secrets, hidden item identifying details, claim ownership evidence (`identifyingDescriptionEncrypted`, `ownershipDetailsEncrypted`, `verificationAnswersEncrypted`), and custody storage bin references.
   - `ItemImage` visibility separation (`PUBLIC` vs `PRIVATE_EVIDENCE`) with HMAC-SHA256 expiring signed URLs and Sharp EXIF stripping (`apps/api/src/lib/storage.ts`).
   - Database-level constraint SQL (`infrastructure/postgres/constraints-and-audit.sql`) enforcing at most one `APPROVED` claim per item and an append-only DB trigger on `audit_logs`.
   - Reference seed script (`apps/api/prisma/seed.ts`) and ER diagram documentation (`documentation/DATABASE_ARCHITECTURE.md`).
3. **Express REST API & Transactional Primitives**
   - Authentication & RBAC (`POST /api/v1/auth/register`, `verify-email`, `resend-verification`, `login`, `refresh`, `logout`, `forgot-password`, `reset-password`, `mfa/setup`, `mfa/verify`).
   - Argon2id password hashing, 5-attempt progressive account lockout, rotating DB-backed refresh sessions with reuse detection, RFC-6238 TOTP MFA, Helmet, CORS, and rate limiting.
   - Hash-chained immutable-style `recordAuditLog` writer (`prevHash` -> `entryHash`).
   - Transactional claim approval (`approveClaimTransaction` with `SELECT ... FOR UPDATE` row lock) and atomic custody intake/two-person handover transactions (`intakeItemToCustodyTransaction`, `handoverItemTransaction`).
   - OpenAPI 3.0 spec served at `/api/docs` and `/api/docs.json`, plus `/api/v1/health`, `/api/v1/users/me`, and `/api/v1/taxonomy/*`.
4. **Next.js Web & Design System**
   - Reusable UI kit (`Button`, `IconButton`, `Input`, `Select`, `StatusBadge`, `ItemCard`, `Modal`, `ConfirmDialog`, `Toast`, `Pagination`, `EmptyState`, `LoadingSkeleton`, `ErrorState`, `DataTable`, `StatCard`).
   - KazanExpress-inspired clean catalogue landing page (`/`), top header, category strip, and sidebar filter panel.
   - Connected auth pages: `/login` (with MFA step), `/register` (with Conduct Policy check), `/verify-email`, `/forgot-password`, `/reset-password`.
5. **Expo Mobile App Foundation**
   - Expo Router tab navigation (`Catalogue`, `Search`, `Report`, `Claims`, `Profile`) + `login` screen configured for Android and iOS (`edu.college.campusfind`), sharing the same `/api/v1` client contracts and design tokens.
6. **Backup & Restoration Runbook**
   - Added `infrastructure/backup/backup-postgres.sh`, `infrastructure/backup/restore-verify.sh`, and `documentation/BACKUP_AND_RESTORE.md`.
7. **Phase 2 Core Application (API & Web)**
   - **Items, Search & Matching API (`apps/api/src/modules/items/`):** Paginated `/api/v1/items` search/filter, `/api/v1/items/my` history, `/api/v1/items/:id` detail + status timeline, `/api/v1/items/lost` & `/api/v1/items/found` (enforcing `AWAITING_DEPOSIT`/`REPORTED_FOUND` until staff custody intake), and non-blocking rule-based matching (`/api/v1/items/:id/matches`).
   - **EXIF-Stripped Upload & Media Serving (`apps/api/src/modules/media/`):** Upgraded `multer` to `^2.0.2`, Sharp EXIF stripping on `/api/v1/items/:id/images`, public serving (`/api/v1/media/public/:key`), and signed expiring private evidence serving (`/api/v1/media/signed`).
   - **Notifications API (`apps/api/src/modules/notifications/`):** `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all`.
   - **Web Core Pages (`apps/web/src/app/`):** `/dashboard` (welcome, search, recent lost/found, possible matches, my reports, my claims, notifications), `/report/lost`, `/report/found`, `/items/[id]`, `/my-reports`, `/notifications`, and `/profile` (profile editor + TOTP MFA enrollment).
8. **Phase 3 Trust & Recovery (API & Web)**
   - **Claims & Private Evidence (`apps/api/src/modules/claims/`):** `POST /api/v1/claims` (encrypts ownership evidence at rest, prevents self/duplicate claims, auto-flags competing claims as `DISPUTED`), `POST /api/v1/claims/:id/evidence` (private EXIF-stripped storage), `GET /api/v1/claims/my`, `GET /api/v1/claims` (staff queue), `GET /api/v1/claims/:id` (signed URLs & decrypted evidence for claimant/staff only), and `PATCH /api/v1/claims/:id` (row-locked `approveClaimTransaction`).
   - **Official Custody & Handover (`apps/api/src/modules/custody/`):** `GET /api/v1/custody`, `POST /api/v1/custody` (physical intake with encrypted storage bin ref), and `POST /api/v1/custody/handover` (verifies `collectionAuthCode`, enforces two-person verification for high-value items, atomically marks item `RETURNED`).
   - **Claim-Scoped Messaging (`apps/api/src/modules/messages/`):** `GET/POST /api/v1/claims/:id/messages` (participant/staff scoped) and `POST /api/v1/messages/:id/report` (flags message & files misconduct report).
   - **Misconduct & Anti-Theft (`apps/api/src/modules/misconduct/`):** `POST /api/v1/misconduct`, `GET /api/v1/misconduct/my`, `GET/PATCH /api/v1/misconduct` (fair moderator investigation & audited account restriction).
   - **Web Trust & Recovery UI (`apps/web/src/app/`):** Claim submission modal on `/items/[id]`, `/claims`, `/claims/[id]` (auth code + signed evidence + messaging), `/staff/custody` (Office Custody Desk), and `/misconduct`.
9. **Phase 4 Administration (API & Web)**
   - **Admin & Governance API (`apps/api/src/modules/admin/admin.routes.ts`):** Role- and MFA-enforced endpoints for live dashboard metrics (`/admin/dashboard`), user search/role assignment/account restriction (`/admin/users*`), item status moderation (`/admin/items*`), category & campus location management (`/admin/categories`, `/admin/locations`), announcements (`/admin/announcements`), non-PII analytics (`/admin/analytics`), hash-chained audit logs (`/admin/audit-logs`), security monitoring (`/admin/security`), and platform settings (`/admin/settings/:key`).
   - **Admin Web Portal (`apps/web/src/app/admin/page.tsx`):** Tabbed portal for Overview, Users & Roles, Misconduct & Report Moderation, Non-PII Analytics, Taxonomy & Announcements, and Audit Logs & Security Monitoring.
10. **Phase 5 Mobile Applications (Android & iOS via Expo Router)**
    - **Push Token & Preferences API (`apps/api/src/modules/notifications/notifications.routes.ts`):** `POST/DELETE /api/v1/notifications/device-tokens` (FCM / APNs / Expo push registration) and `PATCH /api/v1/notifications/preferences`.
    - **Mobile Auth & API Client (`apps/mobile/src/`):** SecureStore-backed token persistence, automatic refresh-token rotation, multipart image uploads, and `AuthContext` with `registerPushNotifications`.
    - **Full Android & iOS Screens (`apps/mobile/app/`):** Onboarding (`login`, `register`, `verify-email`), live `Catalogue`, `Search` with category/location/custody filters, `Report` (Lost/Found with `expo-image-picker` photo attachment & No-Forced-Reward policy), `items/[id]` (detail + claim submission + private evidence upload), `Claims` & `claims/[id]` (auth code + claim-scoped messaging), `my-reports`, `notifications`, `misconduct`, and `Profile`.

11. **Phase 6 Production Readiness**
    - **Security & Hardening Tests (`apps/api/tests/security.api.test.ts`):** Verified Helmet headers, RBAC privilege-escalation blocks, malformed UUID/SQLi param rejection, media path-traversal blocks, malicious file upload rejection, and Sharp EXIF metadata stripping.
    - **E2E & Load Testing:** Added Playwright E2E suite (`apps/web/playwright.config.ts`, `apps/web/e2e/campus-find.spec.ts`) and k6 load testing script (`infrastructure/load-tests/campus-find-k6.js`) targeting 100 pilot / 500 production VUs.
    - **Deployment & CI/CD:** Added production multi-stage Dockerfiles (`infrastructure/docker/`), `infrastructure/docker-compose.yml`, Nginx rate-limited reverse proxy (`infrastructure/nginx/campus-find.conf`), EAS build profiles (`apps/mobile/eas.json`), and GitHub Actions CI (`.github/workflows/ci.yml`).
    - **Compliance & Operations Docs:** Added `documentation/DEPLOYMENT_GUIDE.md`, `documentation/PRIVACY_AND_RETENTION_POLICY.md`, `documentation/INCIDENT_RESPONSE.md`, and `documentation/ACCESSIBILITY_AND_SECURITY_CHECKLIST.md`.

## Automated Verification Results (Phase 6)
- `npm run typecheck`: Passed across all 7 workspaces (`api`, `web`, `mobile`, `types`, `validation`, `shared`, `design-system`).
- `npm run test`: Passed 9 test files / 38 tests in `@campus-find/api` (including `security.api.test.ts`, with Prisma mocked).
- `npm run build`: Passed for all shared packages, `@campus-find/api` (`tsc`), and `@campus-find/web` (`next build`, 19 routes).

## Pending Staging / Operational Tasks (Requires Target Infrastructure)
- **Live PostgreSQL & Redis:** Run `prisma migrate deploy`, `infrastructure/postgres/constraints-and-audit.sql`, `npm run db:seed`, and `infrastructure/backup/restore-verify.sh` against the college's staging/production PostgreSQL database.
- **Live E2E, Load & Mobile Store Builds:** Run Playwright E2E against running staging servers, execute k6 load tests against staging to validate concurrency targets, and run `eas build` with college Apple/Google developer credentials.

## Important Architectural Decisions
1. **Independent State Machines:** `ItemStatus`, `ClaimStatus`, and `CustodyStatus` are modeled and validated independently so multiple competing claims can be tracked without corrupting item state.
2. **Defense-in-Depth for Evidence & Audits:** Sensitive claim details and custody storage bins are encrypted with AES-256-GCM; private evidence images use HMAC-signed expiring URLs instead of public links; `audit_logs` uses SHA-256 hash chaining backed by a PostgreSQL immutability trigger.
3. **Deduplicated React 19.0.0:** Pinned `react` and `react-dom` to `19.0.0` across root overrides and `apps/web` to match Expo SDK 53 (`apps/mobile`).

## Commands to Run the Project
```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example apps/api/.env
# Set DATABASE_URL, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, ENCRYPTION_KEY in apps/api/.env

# 3. Generate Prisma client, migrate PostgreSQL, apply DB safety constraints, and seed taxonomy
npm run db:generate
npm run db:migrate
psql "$DATABASE_URL" -f infrastructure/postgres/constraints-and-audit.sql
npm run db:seed

# 4. Run development servers
npm run dev:api     # http://localhost:4000 (Swagger docs: http://localhost:4000/api/docs)
npm run dev:web     # http://localhost:3000
npm run dev:mobile  # Expo dev server (Android / iOS)

# 5. Verify typechecks, tests, and production builds
npm run typecheck
npm run test
npm run build
```
