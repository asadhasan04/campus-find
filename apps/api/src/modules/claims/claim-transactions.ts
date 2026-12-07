import { canTransitionClaimStatus, canTransitionItemStatus } from '@campus-find/shared';
import type { ClaimStatus, ItemStatus, RoleName } from '@campus-find/types';
import { recordAuditLog } from '../../lib/audit.js';
import { generateReferenceCode } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

/**
 * Transactional claim approval with PostgreSQL row-level lock (`FOR UPDATE`) on the item
 * to guarantee zero simultaneous conflicting approvals across concurrent staff requests.
 */
export async function approveClaimTransaction(params: {
  claimId: string;
  reviewerId: string;
  reviewerRole: RoleName;
  reviewNotes: string;
  ipAddress?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const claim = await tx.claim.findUnique({
      where: { id: params.claimId },
      include: { item: true },
    });

    if (!claim) {
      throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim record not found');
    }

    if (claim.claimantId === params.reviewerId) {
      throw new AppError(
        403,
        'SELF_APPROVAL_FORBIDDEN',
        'Reviewers cannot approve their own ownership claim'
      );
    }

    // Lock parent item row to serialize concurrent claim approvals on the same item
    await tx.$queryRaw`SELECT id FROM items WHERE id = ${claim.itemId}::uuid FOR UPDATE`;

    const existingApproved = await tx.claim.findFirst({
      where: {
        itemId: claim.itemId,
        status: 'APPROVED',
        id: { not: claim.id },
      },
    });

    if (existingApproved) {
      throw new AppError(
        409,
        'CONFLICTING_CLAIM_APPROVAL',
        'Another ownership claim has already been approved for this item'
      );
    }

    const fromClaimStatus = claim.status as ClaimStatus;
    if (!canTransitionClaimStatus(fromClaimStatus, 'APPROVED')) {
      throw new AppError(
        409,
        'INVALID_CLAIM_TRANSITION',
        `Cannot approve claim from status ${fromClaimStatus}`
      );
    }

    const fromItemStatus = claim.item.status as ItemStatus;
    if (!canTransitionItemStatus(fromItemStatus, 'VERIFIED')) {
      throw new AppError(
        409,
        'INVALID_ITEM_TRANSITION',
        `Item in status ${fromItemStatus} cannot be marked VERIFIED`
      );
    }

    const collectionAuthCode = generateReferenceCode('AUTH');

    const updatedClaim = await tx.claim.update({
      where: { id: claim.id },
      data: {
        status: 'APPROVED',
        reviewedById: params.reviewerId,
        reviewedAt: new Date(),
        reviewNotes: params.reviewNotes,
        collectionAuthCode,
      },
    });

    await tx.claimStatusHistory.create({
      data: {
        claimId: claim.id,
        fromStatus: claim.status,
        toStatus: 'APPROVED',
        changedBy: params.reviewerId,
        reason: params.reviewNotes,
      },
    });

    await tx.item.update({
      where: { id: claim.itemId },
      data: { status: 'VERIFIED' },
    });

    await tx.itemStatusHistory.create({
      data: {
        itemId: claim.itemId,
        fromStatus: claim.item.status,
        toStatus: 'VERIFIED',
        changedBy: params.reviewerId,
        reason: `Claim ${claim.claimCode} approved`,
      },
    });

    await tx.custodyRecord.updateMany({
      where: { itemId: claim.itemId, status: 'IN_CUSTODY' },
      data: { status: 'RELEASE_AUTHORIZED', claimId: claim.id },
    });

    await recordAuditLog(
      {
        actorId: params.reviewerId,
        actorRole: params.reviewerRole,
        action: 'CLAIM_APPROVED_TRANSACTIONAL',
        entity: 'claim',
        entityId: claim.id,
        metadata: {
          itemId: claim.itemId,
          claimCode: claim.claimCode,
        },
        ipAddress: params.ipAddress ?? null,
      },
      tx
    );

    return updatedClaim;
  });
}
