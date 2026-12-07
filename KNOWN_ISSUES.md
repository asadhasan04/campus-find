# CAMPUS FIND — Known Issues & Outstanding Work

## 1. Environment & Infrastructure Blockers
1. **No Local PostgreSQL / Docker Binaries (`psql`, `pg_dump`, `docker`):**
   - Local testing used `@electric-sql/pglite` (`127.0.0.1:5432`) persisted to `apps/api/.pgdata/`.
   - Native PostgreSQL 16 migration files (`prisma migrate dev`), `pg_dump`/`pg_restore` backup verification, and Docker Compose startup have not yet been executed on a real PostgreSQL host.
2. **Missing External Provider Credentials:**
   - **Resend (`RESEND_API_KEY`):** Not configured locally; registration/reset/notification emails return `NOT_CONFIGURED` cleanly without faking delivery.
   - **FCM & APNs:** Push delivery to physical Android/iOS devices is not verified.
   - **Redis (`REDIS_URL`):** `express-rate-limit` currently runs in-memory; configure a Redis store before deploying multiple API replicas.
   - **Cloud Object Storage:** Currently stores files locally under `apps/api/uploads/`. Production multi-node deployments require S3/Cloudinary private object storage.

## 2. Testing & Operational Limitations
1. **Mobile Simulator / Physical Device Testing:** Android and iOS screens passed TypeScript static checks (`tsc --noEmit`), but have not been executed on Android Emulator, iOS Simulator (macOS required), or physical phones.
2. **Playwright Chromium Browser Run:** Playwright specs exist in `apps/web/e2e/campus-find.spec.ts` and typecheck cleanly, but Chromium browser E2E has not been executed interactively here.
3. **Hard User Deletion vs. Immutable Audit Trigger:** Because `trg_audit_logs_no_update` blocks `UPDATE` and `DELETE` on `audit_logs`, hard-deleting a user who has generated audit entries fails with `P0001`. Production user offboarding must use account restriction/deactivation (`isRestricted = true`) rather than `DELETE FROM users`.
4. **Password Reset UI / Mobile Flow:** Web has `/forgot-password` and `/reset-password`; mobile relies on web or login link for password reset (`apps/mobile` does not yet include dedicated forgot/reset screens).
