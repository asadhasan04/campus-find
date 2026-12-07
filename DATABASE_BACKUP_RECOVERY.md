# CAMPUS FIND — Database Backup & Recovery Report

## 1. Implemented Backup & Restore Procedures
- **Backup Script:** `infrastructure/backup/backup-postgres.sh` (runs `pg_dump --format=custom`, generates `.sha256` integrity digest, prunes dumps older than `RETENTION_DAYS`).
- **Restore Verification Script:** `infrastructure/backup/restore-verify.sh` (verifies SHA-256 checksum, creates isolated scratch DB, runs `pg_restore --exit-on-error`, verifies core table counts, drops scratch DB).
- **Runbook:** `documentation/BACKUP_AND_RESTORE.md`.

## 2. Verification Status

| Check | Status | Details |
| --- | --- | --- |
| Local persistent database storage (`.pgdata`) across restart | **Passed** | Verified via `verify-live-system.ts`: item/claim/custody/audit records & uploaded files persisted cleanly after server restart. |
| Native `pg_dump` / `pg_restore` backup & scratch restore | **Blocked by Missing Infrastructure** | `psql`, `pg_dump`, `pg_restore`, and `docker` are not installed on this Windows machine. Must be executed on staging PostgreSQL 16 prior to go-live. |
| Private object storage backup/replication | **Not Tested** | Local `uploads/` verified on disk; cloud S3/Cloudinary lifecycle/versioning policies depend on chosen storage provider. |
