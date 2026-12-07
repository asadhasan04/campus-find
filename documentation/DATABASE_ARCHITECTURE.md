# CAMPUS FIND — Database Architecture

## Overview
CAMPUS FIND uses a normalized **PostgreSQL** database managed via **Prisma ORM** (`apps/api/prisma/schema.prisma`). All primary keys use UUIDs (`@db.Uuid`), foreign keys enforce referential integrity, and sensitive fields (`hiddenIdentifyingEncrypted`, `storageReferenceEncrypted`, `mfaSecretEncrypted`) are encrypted at rest before storage.

## Entity Relationship Diagram

```mermaid
erDiagram
    ROLES ||--o{ USERS : assigns
    USERS ||--o{ SESSIONS : owns
    USERS ||--o{ VERIFICATION_TOKENS : requests
    USERS ||--o{ ITEMS : reports
    CATEGORIES ||--o{ ITEMS : classifies
    LOCATIONS ||--o{ ITEMS : locates
    ITEMS ||--o{ ITEM_IMAGES : has
    ITEMS ||--o{ ITEM_STATUS_HISTORY : tracks
    ITEMS ||--o{ MATCHES : lost_or_found
    ITEMS ||--o{ CLAIMS : receives
    USERS ||--o{ CLAIMS : submits
    ITEMS ||--o| CUSTODY_RECORDS : held_under
    CLAIMS ||--o| CUSTODY_RECORDS : authorizes_release
    CLAIMS ||--o{ MESSAGES : scopes
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ DEVICE_TOKENS : registers
    USERS ||--o{ MISCONDUCT_REPORTS : files_or_reviewed
    USERS ||--o{ AUDIT_LOGS : generates
```

## Core Tables & Security Controls

| Table | Purpose | Key Security / Integrity Rules |
| --- | --- | --- |
| `roles` | Five RBAC roles (`STUDENT`, `FACULTY`, `STAFF`, `MODERATOR`, `SUPER_ADMIN`) | Least-privilege permission lists |
| `users` | Verified college accounts | Argon2id password hash, encrypted MFA secret, lockout counters |
| `sessions` | Database-backed refresh tokens | SHA-256 token hash, revocable on logout/password reset |
| `verification_tokens` | Email OTP and password reset tokens | Hashed tokens with strict expiration & single-use timestamp |
| `categories` / `locations` | Managed taxonomy & campus zones | `isHighValue` flags two-person custody handover requirement |
| `items` | Lost and Found reports | Public fields separated from AES-256-GCM encrypted `hiddenIdentifyingEncrypted` |
| `item_images` | Object storage references | Distinguishes `PUBLIC` vs `PRIVATE_EVIDENCE` visibility; private evidence uses signed expiring URLs; EXIF stripped |
| `item_status_history` | Immutable item status audit trail | Records every independent item lifecycle transition |
| `matches` | Rule-based Lost <-> Found candidates | Unique `(lostItemId, foundItemId)`, weighted score breakdown |
| `claims` | Ownership verification claims | Independent claim lifecycle; sensitive evidence encrypted via AES-256-GCM; partial unique index blocks >1 `APPROVED` claim per item |
| `claim_status_history` | Immutable claim status audit trail | Records every independent claim lifecycle transition |
| `custody_records` | Physical office custody & handovers | Encrypted storage bin reference; atomic intake/handover transactions; dual-verifier support |
| `notifications` / `device_tokens` | In-app + FCM/APNs alerts | Lock-screen notifications omit sensitive identifying details |
| `misconduct_reports` | Anti-theft & harassment complaints | Tracks investigation notes, escalation, and fair resolution |
| `messages` | Claim-scoped communication | No unrestricted anonymous chat; abuse-flaggable |
| `audit_logs` | Tamper-evident audit accountability | Append-only hash-chained (`prevHash`/`entryHash`) + PostgreSQL trigger blocking `UPDATE`/`DELETE` |
| `platform_settings` | Configurable thresholds & retention | JSON config for matching weights & archival policy |
