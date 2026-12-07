import type { Prisma, PrismaClient } from '@prisma/client';
import { computeAuditEntryHash } from './crypto.js';
import { prisma } from './prisma.js';

export interface AuditInput {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  status?: 'SUCCESS' | 'DENIED';
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
  userAgent?: string | null;
}

type AuditWriter = Pick<PrismaClient, 'auditLog'> | Prisma.TransactionClient;

/**
 * Records an append-only, hash-chained audit entry.
 * Application code never updates or deletes audit_logs; DB triggers also enforce immutability.
 */
export async function recordAuditLog(
  input: AuditInput,
  writer: AuditWriter = prisma
): Promise<void> {
  try {
    const latest = await writer.auditLog.findFirst({
      orderBy: { createdAt: 'desc' },
      select: { entryHash: true },
    });

    const createdAt = new Date();
    const status = input.status ?? 'SUCCESS';
    const prevHash = latest?.entryHash ?? null;
    const entryHash = computeAuditEntryHash({
      prevHash,
      actorId: input.actorId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId ?? null,
      status,
      createdAtIso: createdAt.toISOString(),
    });

    await writer.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId ?? null,
        status,
        metadata: input.metadata,
        prevHash,
        entryHash,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent?.slice(0, 500) ?? null,
        createdAt,
      },
    });
  } catch (error) {
    console.error('AuditLog write failure:', error);
  }
}
