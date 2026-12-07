# CAMPUS FIND — Security Incident Response Procedure

## 1. Severity Classification
- **SEV-1 (Critical):** Suspected credential/secret leak, unauthorized database access, privilege escalation, or mass session compromise.
- **SEV-2 (High):** Repeated brute-force / refresh-token reuse alerts, suspected fake-claim ring, or harassment/extortion misconduct escalation.
- **SEV-3 (Medium):** Availability degradation, rate-limit spikes, or minor validation defects.

## 2. Immediate Containment Steps
1. **Inspect Security Telemetry:** Review `GET /api/v1/admin/security` and `GET /api/v1/admin/audit-logs` for anomalous `AUTH_REFRESH_TOKEN_REUSE_DETECTED`, `AUTH_ACCOUNT_LOCKED`, or `ADMIN_*` events.
2. **Revoke Active Sessions:** Rotate `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` and revoke affected rows in `sessions` (`UPDATE sessions SET revoked_at = NOW()`).
3. **Restrict Compromised Accounts:** Use `PATCH /api/v1/admin/users/:id/restriction` to lock compromised or abusive accounts immediately.
4. **Preserve Evidence:** Do **not** alter `audit_logs` (enforced append-only by DB trigger and SHA-256 hash chain). Export relevant logs for institutional review.

## 3. Recovery & Restoration
1. Patch the root cause and rotate affected secrets (`ENCRYPTION_KEY` rotation requires re-encrypting stored fields).
2. If data corruption occurred, execute `infrastructure/backup/restore-verify.sh` against the latest verified PostgreSQL `.dump` and `.sha256` checksum before promoting restored data.

## 4. Notification & Post-Incident Review
- Notify college IT security and, where personal data is impacted under the DPDP Act, issue required notices to affected users and authorities within statutory timelines.
- Document root cause, timeline, and preventive controls in a post-incident review.
