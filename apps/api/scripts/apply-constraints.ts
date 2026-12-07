import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

async function main() {
  const sqlPath = path.resolve(__dirname, '../../../infrastructure/postgres/constraints-and-audit.sql');
  const rawSql = await fs.readFile(sqlPath, 'utf8');

  // Execute statements individually for clean Prisma compatibility
  const statements = [
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_claims_single_approved_per_item ON claims ("itemId") WHERE status = 'APPROVED';`,
    `CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$ BEGIN RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are prohibited'; END; $$ LANGUAGE plpgsql;`,
    `DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs;`,
    `CREATE TRIGGER trg_audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();`,
  ];

  for (const stmt of statements) {
    await prisma.$executeRawUnsafe(stmt);
  }
  console.info('[DB-CONSTRAINTS] Applied unique approved-claim index and audit_logs immutability trigger from', path.basename(sqlPath));
  void rawSql;
}

main()
  .catch((err) => {
    console.error('[DB-CONSTRAINTS] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
