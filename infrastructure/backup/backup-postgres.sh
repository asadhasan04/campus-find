#!/usr/bin/env bash
set -euo pipefail

# Automated PostgreSQL Backup Script for CAMPUS FIND
# Requires: DATABASE_URL, BACKUP_DIR (default ./backups), RETENTION_DAYS (default 30)

: "${DATABASE_URL:?DATABASE_URL must be set}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/campus_find_${TIMESTAMP}.dump"

mkdir -p "${BACKUP_DIR}"

echo "[BACKUP] Creating compressed custom-format backup at ${BACKUP_FILE}..."
pg_dump "${DATABASE_URL}" --format=custom --no-owner --no-privileges --file="${BACKUP_FILE}"

sha256sum "${BACKUP_FILE}" > "${BACKUP_FILE}.sha256"
echo "[BACKUP] Checksum written to ${BACKUP_FILE}.sha256"

# Prune backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name "campus_find_*.dump*" -mtime +"${RETENTION_DAYS}" -delete
echo "[BACKUP] Completed successfully."
