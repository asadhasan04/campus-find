# CAMPUS FIND — Backup & Restoration Runbook

## Objectives
- **RPO (Recovery Point Objective):** 24 hours (daily automated `pg_dump` + WAL archiving on managed Postgres).
- **RTO (Recovery Time Objective):** < 60 minutes.

## Automated Backup Procedure
Run `infrastructure/backup/backup-postgres.sh` via cron or CI/CD scheduled job:
```bash
DATABASE_URL="postgresql://..." BACKUP_DIR="/var/backups/campus-find" RETENTION_DAYS=30 ./infrastructure/backup/backup-postgres.sh
```
Each backup produces a PostgreSQL custom-format `.dump` file and a `.sha256` integrity digest. Store off-site encrypted copies in private object storage.

## Tested Restoration Verification
Never treat a backup as valid until restoration has been tested. Run `infrastructure/backup/restore-verify.sh` weekly against a staging/ephemeral PostgreSQL instance:
```bash
BACKUP_FILE="/var/backups/campus-find/campus_find_20261207T020000Z.dump" \
PG_ADMIN_URL="postgresql://postgres:CHANGE_ME@localhost:5432/postgres" \
./infrastructure/backup/restore-verify.sh
```
The script verifies the SHA-256 digest, creates an isolated scratch database, runs `pg_restore --exit-on-error`, confirms core table counts, and drops the scratch database.
