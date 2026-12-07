import {
  canTransitionCustodyStatus,
  canTransitionItemStatus,
} from '@campus-find/shared';
import type { CustodyStatus, ItemStatus, RoleName } from '@campus-find/types';
import { recordAuditLog } from '../../lib/audit.js';
import { encryptSensitiveText, generateReferenceCode } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

/**
 * Atomically logs physical receipt of a found item at the college Lost & Found office.
 */
export async function intakeItemToCustodyTransaction(params: {
  itemId: string;
  staffId: string;
  staffRole: RoleName;
  storageReference: string;
  twoPersonRequired?: boolean;
  intakeNotes?: string;
  ipAddress?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM items WHERE id = ${params.itemId}::uuid FOR UPDATE`;

    const item = await tx.item.findUnique({ where: { id: params.itemId } });
    if (!item) {
      throw new AppError(404, 'ITEM_NOT_FOUND', 'Item report not found');
    }
    if (item.type !== 'FOUND') {
      throw new AppError(400, 'INVALID_ITEM_TYPE', 'Only FOUND items can enter college custody');
    }

    const fromStatus = item.status as ItemStatus;
    if (!canTransitionItemStatus(fromStatus, 'IN_COLLEGE_CUSTODY')) {
      throw new AppError(
        409,
        'INVALID_ITEM_TRANSITION',
        `Item in status ${fromStatus} cannot enter custody`
      );
    }

    const existingCustody = await tx.custodyRecord.findUnique({
      where: { itemId: params.itemId },
    });
    if (existingCustody) {
      throw new AppError(409, 'CUSTODY_EXISTS', 'Custody record already exists for this item');
    }

    const custodyCode = generateReferenceCode('CUS');
    const custody = await tx.custodyRecord.create({
      data: {
        custodyCode,
        itemId: item.id,
        status: 'IN_CUSTODY',
        receivedById: params.staffId,
        storageReferenceEncrypted: encryptSensitiveText(params.storageReference),
        twoPersonRequired: Boolean(params.twoPersonRequired || item.isHighValue),
        intakeNotes: params.intakeNotes ?? null,
      },
    });

    await tx.item.update({
      where: { id: item.id },
      data: {
        status: 'IN_COLLEGE_CUSTODY',
        inCollegeCustody: true,
      },
    });

    await tx.itemStatusHistory.create({
      data: {
        itemId: item.id,
        fromStatus: item.status,
        toStatus: 'IN_COLLEGE_CUSTODY',
        changedBy: params.staffId,
        reason: `Physical custody confirmed (${custodyCode})`,
      },
    });

    await recordAuditLog(
      {
        actorId: params.staffId,
        actorRole: params.staffRole,
        action: 'CUSTODY_INTAKE_CONFIRMED',
        entity: 'custody_record',
        entityId: custody.id,
        metadata: { itemId: item.id, custodyCode },
        ipAddress: params.ipAddress ?? null,
      },
      tx
    );

    return custody;
  });
}

/**
 * Atomically records physical handover of an approved item to the verified owner,
 * enforcing two-person staff verification for high-value items.
 */
export async function handoverItemTransaction(params: {
  claimId: string;
  collectionAuthCode: string;
  releasedById: string;
  releasedByRole: RoleName;
  secondVerifierStaffId?: string;
  handoverNotes?: string;
  ipAddress?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const claim = await tx.claim.findUnique({
      where: { id: params.claimId },
      include: { item: true },
    });

    if (!claim) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');
    }

    await tx.$queryRaw`SELECT id FROM items WHERE id = ${claim.itemId}::uuid FOR UPDATE`;

    if (claim.status !== 'APPROVED') {
      throw new AppError(409, 'CLAIM_NOT_APPROVED', 'Only APPROVED claims can be handed over');
    }

    if (claim.collectionAuthCode !== params.collectionAuthCode) {
      throw new AppError(403, 'INVALID_AUTH_CODE', 'Collection authorization code mismatch');
    }

    const custody = await tx.custodyRecord.findUnique({
      where: { itemId: claim.itemId },
    });

    if (!custody) {
      throw new AppError(409, 'CUSTODY_RECORD_REQUIRED', 'Official custody record not found');
    }

    if (!canTransitionCustodyStatus(custody.status as CustodyStatus, 'RETURNED')) {
      throw new AppError(
        409,
        'INVALID_CUSTODY_TRANSITION',
        `Custody in status ${custody.status} cannot be released`
      );
    }

    if (custody.twoPersonRequired || claim.item.isHighValue) {
      if (!params.secondVerifierStaffId) {
        throw new AppError(
          400,
          'SECOND_VERIFIER_REQUIRED',
          'High-value item handover requires two-person staff verification'
        );
      }
      if (params.secondVerifierStaffId === params.releasedById) {
        throw new AppError(
          400,
          'DISTINCT_VERIFIER_REQUIRED',
          'Second verifier must be a different staff member'
        );
      }
    }

    if (!canTransitionItemStatus(claim.item.status as ItemStatus, 'RETURNED')) {
      throw new AppError(
        409,
        'INVALID_ITEM_TRANSITION',
        `Item in status ${claim.item.status} cannot transition to RETURNED`
      );
    }

    const releasedAt = new Date();
    const updatedCustody = await tx.custodyRecord.update({
      where: { id: custody.id },
      data: {
        status: 'RETURNED',
        releasedById: params.releasedById,
        secondVerifierId: params.secondVerifierStaffId ?? null,
        claimId: claim.id,
        releasedAt,
        handoverNotes: params.handoverNotes ?? null,
      },
    });

    await tx.item.update({
      where: { id: claim.itemId },
      data: { status: 'RETURNED' },
    });

    await tx.itemStatusHistory.create({
      data: {
        itemId: claim.itemId,
        fromStatus: claim.item.status,
        toStatus: 'RETURNED',
        changedBy: params.releasedById,
        reason: `Handover completed for claim ${claim.claimCode}`,
      },
    });

    await recordAuditLog(
      {
        actorId: params.releasedById,
        actorRole: params.releasedByRole,
        action: 'CUSTODY_HANDOVER_RETURNED',
        entity: 'custody_record',
        entityId: custody.id,
        metadata: {
          itemId: claim.itemId,
          claimId: claim.id,
          secondVerifierStaffId: params.secondVerifierStaffId ?? null,
        },
        ipAddress: params.ipAddress ?? null,
      },
      tx
    );

    return updatedCustody;
  });
}
