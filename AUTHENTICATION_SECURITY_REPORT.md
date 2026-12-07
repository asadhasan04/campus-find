# CAMPUS FIND — Authentication & Security Report

## 1. Security Controls Implemented
- **Password Hashing:** Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`) via `argon2` (`apps/api/src/lib/crypto.ts`).
- **OTP Hardening (`auth.service.ts`):**
  - 6-digit cryptographically random OTP (`crypto.randomInt`).
  - SHA-256 hashed before storage in `verification_tokens.tokenHash`.
  - **5-minute expiry** (`VERIFICATION_TTL_MS = 300_000`).
  - **Single-use** (`usedAt` timestamp).
  - **Max 5 verification attempts** (`attemptCount >= 5` invalidates the token).
  - **60-second resend cooldown** (`429 OTP_RESEND_COOLDOWN`).
  - Zero OTP values logged or returned in API responses.
- **Sessions & Refresh Token Rotation:**
  - Refresh tokens hashed with SHA-256 in PostgreSQL `sessions`.
  - Rotation on `POST /api/v1/auth/refresh` with **reuse detection**: presenting a previously rotated/revoked token revokes all active sessions for that user and logs `AUTH_REFRESH_TOKEN_REUSE_DETECTED`.
  - `POST /api/v1/auth/logout` revokes the session in PostgreSQL.
- **MFA & Account Lockout:**
  - RFC-6238 TOTP MFA (`setupMfa`, `verifyAndEnableMfa`) with AES-256-GCM encrypted secret (`mfaSecretEncrypted`).
  - `SUPER_ADMIN` actions require `mfaVerified: true` (`403 MFA_REQUIRED` otherwise).
  - 5 failed logins trigger a 15-minute lockout (`423 ACCOUNT_LOCKED`).
- **College Domain & Password Rules:**
  - Registration restricted to `@rnsit.ac.in` (`ALLOWED_EMAIL_DOMAINS=rnsit.ac.in`), with whitespace trimming and lowercase normalization across all auth flows. Existing privileged admin/staff accounts remain able to sign in without lockout.
  - Password minimum length set to **6 characters** (`max 128`, no truncation) across `@campus-find/validation`, API, Web, and Mobile, with Lucide/Ionicons show/hide password toggle (`PasswordInput` / `PasswordField`).
- **HTTP & Input Hardening:** Helmet headers, strict CORS origin allowlist, Zod validation on all inputs, Multer MIME whitelist (`image/jpeg`, `image/png`, `image/webp`) + Sharp EXIF stripping, path traversal rejection on `/api/v1/media/*`, and hash-chained `audit_logs` protected by a PostgreSQL immutability trigger.

## 2. Security Audit Test Results

| Test Case | Status | Evidence |
| --- | --- | --- |
| Argon2id hashing & verification | **Passed** | `tests/crypto.test.ts` |
| AES-256-GCM field & JSON encryption | **Passed** | `tests/crypto.test.ts`, `tests/architecture.test.ts` |
| TOTP generation & verification | **Passed** | `tests/crypto.test.ts`, live `verify-live-system.ts` |
| College email domain & staff self-registration block | **Passed** | `tests/auth.api.test.ts` |
| 60s OTP resend cooldown & 5-attempt cap | **Passed** | `tests/auth.api.test.ts`, live `verify-live-system.ts` |
| Refresh token revocation on logout across restart | **Passed** | Live `verify-live-system.ts` (`401` after logout & restart) |
| Privilege escalation & `SUPER_ADMIN` MFA enforcement | **Passed** | `tests/admin.api.test.ts`, `tests/security.api.test.ts`, live `verify-live-system.ts` |
| SQLi-like UUID params, path traversal & HTML upload rejection | **Passed** | `tests/security.api.test.ts` |
| EXIF metadata stripping on JPEG upload | **Passed** | `tests/security.api.test.ts`, live `verify-live-system.ts` |
| PostgreSQL `audit_logs` immutability trigger (`UPDATE` blocked) | **Passed** | Live `verify-live-system.ts` (`P0001` raised) |
| Redis-backed distributed rate limiting across multiple instances | **Not Tested** | Current rate limiter uses in-memory store (`express-rate-limit`); Redis store required for multi-node production. |
