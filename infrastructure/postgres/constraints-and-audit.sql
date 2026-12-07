-- ==============================================================================
-- CAMPUS FIND - PostgreSQL Database-Level Safety Constraints & Audit Immutability
-- Apply after Prisma schema migrations: psql "$DATABASE_URL" -f constraints-and-audit.sql
-- ==============================================================================

-- 1. Guarantee at most ONE approved claim per item at the database level
CREATE UNIQUE INDEX IF NOT EXISTS idx_claims_single_approved_per_item
  ON claims ("itemId")
  WHERE status = 'APPROVED';

-- 2. Enforce append-only immutability on audit_logs
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are prohibited';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();
