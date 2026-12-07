# CAMPUS FIND — Data Storage Architecture

## 1. Authoritative Data Flow

```text
Web (Next.js) / Mobile (Expo Android & iOS)
                │
                ▼
      Express.js REST API (/api/v1)
        │               │               │
        ▼               ▼               ▼
   PostgreSQL       Private Object    Resend / FCM / APNs
 (Authoritative)    Storage (Media)    (Delivery Only)
```

## 2. Database Storage (PostgreSQL + Prisma)
- **Schema:** `apps/api/prisma/schema.prisma` (17 relational tables using UUID primary keys).
- **Separated State Machines:** `Item.status` (`ItemStatus`) and `Claim.status` (`ClaimStatus`) + `CustodyRecord.status` (`CustodyStatus`) operate independently, each backed by its own history table (`item_status_history`, `claim_status_history`).
- **Database-Level Integrity (`infrastructure/postgres/constraints-and-audit.sql`):**
  - Partial unique index `idx_claims_single_approved_per_item` guarantees at most one `APPROVED` claim per item.
  - Trigger `trg_audit_logs_no_update` blocks `UPDATE` and `DELETE` on `audit_logs`.
- **Encrypted Fields at Rest (AES-256-GCM):**
  - `users.mfaSecretEncrypted`
  - `items.hiddenIdentifyingEncrypted`
  - `claims.identifyingDescriptionEncrypted`, `claims.ownershipDetailsEncrypted`, `claims.verificationAnswersEncrypted`
  - `custody_records.storageReferenceEncrypted`

## 3. Private Object Storage & Media Access
- PostgreSQL stores only `storageKey`, MIME type, byte size, `exifStripped` flag, and `visibility` (`PUBLIC` vs `PRIVATE_EVIDENCE`) in `item_images` and `claims.supportingEvidenceKeys`—never raw image binaries.
- All uploaded JPEG/PNG/WebP images are re-encoded via `sharp` without metadata (`stripExifAndStoreImage` in `apps/api/src/lib/storage.ts`), removing GPS/camera EXIF tags.
- **Public Images (`public/...`):** Served via `GET /api/v1/media/public/:key` (explicitly rejects `private-evidence/` paths).
- **Private Evidence (`private-evidence/...`):** Never assigned permanent public URLs. Access requires a short-lived HMAC-SHA256 signed URL (`GET /api/v1/media/signed?key=...&exp=...&sig=...`) generated only for authorized claimants or staff.
- **Persistence:** Local dev writes to `resolveUploadRoot()` (`UPLOAD_DIR` or `apps/api/uploads`). Production deployments should mount persistent storage or configure `CLOUDINARY_*` / S3 private buckets.

## 4. Persistence Verification Results
- **Tested Locally:** Using persistent local PGlite PostgreSQL (`.pgdata` on disk), confirmed items, custody records, uploaded images, revoked sessions, and audit logs survived a full Express HTTP server restart (`persistedAfterRestartStatus = "RETURNED"`, `persistedMediaStatus = 200`, `revokedSessionAfterRestartStatus = 401`).
