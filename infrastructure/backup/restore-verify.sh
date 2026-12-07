#!/usr/bin/env bash
set -euo pipefail

# Automated Backup Restoration Verification Script for CAMPUS FIND
# Restores a backup dump into a temporary verification database and checks schema & counts.

: "${BACKUP_FILE:?Provide BACKUP_FILE=/path/to/campus_find_YYYYMMDDTHHMMSSZ.dump}"
: "${PG_ADMIN_URL:?Provide PG_ADMIN_URL=postgresql://user:pass@host:5432/postgres}"

VERIFY_DB="campus_find_restore_verify_$(date +%s)"

echo "[VERIFY] Verifying checksum..."
sha256sum -c "${BACKUP_FILE}.sha256"

echo "[VERIFY] Creating scratch database ${VERIFY_DB}..."
psql "${PG_ADMIN_URL}" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"${VERIFY_DB}\";"

cleanup() {
  psql "${PG_ADMIN_URL}" -c "DROP DATABASE IF EXISTS \"${VERIFY_DB}\" WITH (FORCE);" >/dev/null 2>&1 || true
}
trap cleanup EXIT

TARGET_URL="${PG_ADMIN_URL%/*}/${VERIFY_DB}"
echo "[VERIFY] Restoring dump into ${VERIFY_DB}..."
pg_restore --dbname="${TARGET_URL}" --no-owner --no-privileges --exit-on-error "${BACKUP_FILE}"

echo "[VERIFY] Running integrity smoke checks..."
psql "${TARGET_URL}" -v ON_ERROR_STOP=1 -c "
  SELECT count(*) AS role_count FROM roles;
  SELECT count(*) AS category_count FROM categories;
  SELECT count(*) AS location_count FROM locations;
  SELECT count(*) AS audit_count FROM audit_logs;
"

echo "[VERIFY] Restoration test passed cleanly."
