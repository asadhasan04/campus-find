import { canTransitionClaimStatus, canTransitionItemStatus } from '@campus-find/shared';
import type { ClaimStatus, ItemStatus, RoleName } from '@campus-find/types';
import type { CreateClaimInput, ReviewClaimInput } from '@campus-find/validation';
import { recordAuditLog } from '../../lib/audit.js';
import {
  decryptSensitiveJson,
  decryptSensitiveText,
  encryptSensitiveJson,
  encryptSensitiveText,
  generateReferenceCode,
} from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import { createSignedObjectUrl, stripExifAndStoreImage } from '../../lib/storage.js';
import { AppError } from '../../middleware/errorHandler.js';
import { approveClaimTransaction } from './claim-transactions.js';

export async function submitClaim(
  claimantId: string,
  claimantRole: RoleName,
  input: CreateClaimInput,
  ctx: { ipAddress?: string | null; userAgent?: string | null }
) {
  const item = await prisma.item.findUnique({ where: { id: input.itemId } });
  if (!item) {
    throw new AppError(404, 'ITEM_NOT_FOUND', 'Item report not found');
  }

  if (item.type !== 'FOUND') {
    throw new AppError(
      400,
      'INVALID_CLAIM_TARGET',
      'Ownership claims can only be submitted against FOUND item reports'
    );
  }

  if (item.reporterId === claimantId) {
    throw new AppError(
      403,
      'SELF_CLAIM_FORBIDDEN',
      'You cannot submit an ownership claim on an item you reported'
    );
  }

  if (item.status === 'RETURNED' || item.status === 'ARCHIVED' || item.status === 'REJECTED') {
    throw new AppError(
      409,
      'ITEM_NOT_CLAIMABLE',
      `Items in status ${item.status} cannot accept new claims`
    );
  }

  const duplicateBySameUser = await prisma.claim.findUnique({
    where: {
      itemId_claimantId: {
        itemId: item.id,
        claimantId,
      },
    },
  });

  if (duplicateBySameUser) {
    throw new AppError(409, 'DUPLICATE_CLAIM', 'You have already submitted a claim for this item');
  }

  const otherActiveClaimsCount = await prisma.claim.count({
    where: {
      itemId: item.id,
      status: { in: ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'DISPUTED'] },
    },
  });

  const isCompetingClaim = otherActiveClaimsCount > 0;
  const initialClaimStatus: ClaimStatus = isCompetingClaim ? 'DISPUTED' : 'PENDING';
  const nextItemStatus: ItemStatus = isCompetingClaim ? 'DISPUTED' : 'CLAIM_PENDING';
  const claimCode = generateReferenceCode('CLM');

  const claim = await prisma.$transaction(async (tx) => {
    const created = await tx.claim.create({
      data: {
        claimCode,
        itemId: item.id,
        claimantId,
        status: initialClaimStatus,
        identifyingDescriptionEncrypted: encryptSensitiveText(input.identifyingDescription),
        ownershipDetailsEncrypted: input.ownershipDetails
          ? encryptSensitiveText(input.ownershipDetails)
          : null,
        verificationAnswersEncrypted: input.verificationAnswers
          ? encryptSensitiveJson(input.verificationAnswers)
          : null,
      },
    });

    await tx.claimStatusHistory.create({
      data: {
        claimId: created.id,
        fromStatus: null,
        toStatus: initialClaimStatus,
        changedBy: claimantId,
        reason: isCompetingClaim
          ? 'Multiple competing claims detected; flagged for manual review'
          : 'Ownership claim submitted',
      },
    });

    if (canTransitionItemStatus(item.status as ItemStatus, nextItemStatus)) {
      await tx.item.update({
        where: { id: item.id },
        data: { status: nextItemStatus },
      });

      await tx.itemStatusHistory.create({
        data: {
          itemId: item.id,
          fromStatus: item.status,
          toStatus: nextItemStatus,
          changedBy: claimantId,
          reason: `Claim ${claimCode} submitted`,
        },
      });
    }

    if (isCompetingClaim) {
      await tx.claim.updateMany({
        where: {
          itemId: item.id,
          id: { not: created.id },
          status: { in: ['PENDING', 'UNDER_REVIEW'] },
        },
        data: { status: 'DISPUTED' },
      });
    }

    await tx.notification.create({
      data: {
        userId: claimantId,
        type: isCompetingClaim ? 'CLAIM_DISPUTED' : 'CLAIM_SUBMITTED',
        title: isCompetingClaim
          ? 'Claim flagged for manual dispute review'
          : 'Ownership claim submitted',
        body: `Your claim (${claimCode}) for report ${item.reportCode} has been received.`,
        metadata: { claimId: created.id, itemId: item.id, claimCode },
      },
    });

    await recordAuditLog(
      {
        actorId: claimantId,
        actorRole: claimantRole,
        action: isCompetingClaim ? 'CLAIM_SUBMITTED_DISPUTE_FLAGGED' : 'CLAIM_SUBMITTED',
        entity: 'claim',
        entityId: created.id,
        metadata: { itemId: item.id, claimCode, competingClaims: otherActiveClaimsCount },
        ...ctx,
      },
      tx
    );

    return created;
  });

  return {
    id: claim.id,
    claimCode: claim.claimCode,
    itemId: claim.itemId,
    status: claim.status,
    isDisputed: isCompetingClaim,
    createdAt: claim.createdAt.toISOString(),
  };
}

export async function attachClaimEvidence(params: {
  claimId: string;
  userId: string;
  role: RoleName;
  files: Express.Multer.File[];
  ipAddress?: string | null;
}) {
  const claim = await prisma.claim.findUnique({ where: { id: params.claimId } });
  if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');

  if (claim.claimantId !== params.userId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the claimant can upload ownership evidence');
  }

  if (params.files.length === 0) {
    throw new AppError(400, 'NO_FILES_PROVIDED', 'Attach at least one valid evidence image');
  }

  const existingKeys = Array.isArray(claim.supportingEvidenceKeys)
    ? (claim.supportingEvidenceKeys as string[])
    : [];

  if (existingKeys.length + params.files.length > 4) {
    throw new AppError(400, 'TOO_MANY_FILES', 'Maximum 4 evidence images allowed per claim');
  }

  const newKeys: string[] = [];
  for (const file of params.files) {
    const stored = await stripExifAndStoreImage({
      buffer: file.buffer,
      mimeType: file.mimetype,
      visibility: 'PRIVATE_EVIDENCE',
      folder: `claims/${claim.id}`,
    });
    newKeys.push(stored.storageKey);
  }

  const allKeys = [...existingKeys, ...newKeys];
  await prisma.claim.update({
    where: { id: claim.id },
    data: { supportingEvidenceKeys: allKeys },
  });

  await recordAuditLog({
    actorId: params.userId,
    actorRole: params.role,
    action: 'CLAIM_EVIDENCE_UPLOADED',
    entity: 'claim',
    entityId: claim.id,
    metadata: { addedCount: newKeys.length },
    ipAddress: params.ipAddress ?? null,
  });

  return {
    evidenceCount: allKeys.length,
    signedUrls: allKeys.map((k) => createSignedObjectUrl(k, 300)),
  };
}

export async function listMyClaims(userId: string) {
  const claims = await prisma.claim.findMany({
    where: { claimantId: userId },
    orderBy: { createdAt: 'desc' },
    include: {
      item: {
        include: {
          category: true,
          location: true,
        },
      },
    },
  });

  return claims.map((c) => ({
    id: c.id,
    claimCode: c.claimCode,
    itemId: c.itemId,
    status: c.status,
    collectionAuthCode: c.status === 'APPROVED' ? c.collectionAuthCode : null,
    reviewNotes: c.reviewNotes,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    item: {
      id: c.item.id,
      reportCode: c.item.reportCode,
      title: c.item.title,
      status: c.item.status,
      inCollegeCustody: c.item.inCollegeCustody,
      categoryName: c.item.category.name,
      locationName: c.item.location.name,
    },
  }));
}

export async function listClaimsForReview(statusFilter?: ClaimStatus) {
  const claims = await prisma.claim.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      claimant: {
        select: { id: true, fullName: true, email: true, department: true, designation: true },
      },
      item: {
        include: { category: true, location: true },
      },
    },
    take: 100,
  });

  return claims.map((c) => ({
    id: c.id,
    claimCode: c.claimCode,
    itemId: c.itemId,
    status: c.status,
    collectionAuthCode: c.collectionAuthCode,
    reviewNotes: c.reviewNotes,
    createdAt: c.createdAt.toISOString(),
    claimant: c.claimant,
    item: {
      id: c.item.id,
      reportCode: c.item.reportCode,
      title: c.item.title,
      status: c.item.status,
      inCollegeCustody: c.item.inCollegeCustody,
      isHighValue: c.item.isHighValue,
      categoryName: c.item.category.name,
      locationName: c.item.location.name,
    },
  }));
}

export async function getClaimDetail(
  claimId: string,
  requesterId: string,
  requesterRole: RoleName
) {
  const claim = await prisma.claim.findUnique({
    where: { id: claimId },
    include: {
      claimant: {
        select: { id: true, fullName: true, department: true, designation: true },
      },
      item: {
        include: { category: true, location: true },
      },
      statusHistory: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!claim) {
    throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');
  }

  const isPrivileged =
    requesterRole === 'STAFF' ||
    requesterRole === 'MODERATOR' ||
    requesterRole === 'SUPER_ADMIN';

  if (claim.claimantId !== requesterId && !isPrivileged) {
    throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view this claim');
  }

  const evidenceKeys = Array.isArray(claim.supportingEvidenceKeys)
    ? (claim.supportingEvidenceKeys as string[])
    : [];

  let hiddenItemDetails: string | null = null;
  if (isPrivileged && claim.item.hiddenIdentifyingEncrypted) {
    try {
      hiddenItemDetails = decryptSensitiveText(claim.item.hiddenIdentifyingEncrypted);
    } catch {
      hiddenItemDetails = null;
    }
  }

  return {
    id: claim.id,
    claimCode: claim.claimCode,
    itemId: claim.itemId,
    claimantId: claim.claimantId,
    claimant: claim.claimant,
    status: claim.status,
    identifyingDescription: decryptSensitiveText(claim.identifyingDescriptionEncrypted),
    ownershipDetails: claim.ownershipDetailsEncrypted
      ? decryptSensitiveText(claim.ownershipDetailsEncrypted)
      : null,
    verificationAnswers: claim.verificationAnswersEncrypted
      ? decryptSensitiveJson<Record<string, string>>(claim.verificationAnswersEncrypted)
      : null,
    evidenceSignedUrls: evidenceKeys.map((k) => createSignedObjectUrl(k, 300)),
    collectionAuthCode:
      claim.status === 'APPROVED' && (claim.claimantId === requesterId || isPrivileged)
        ? claim.collectionAuthCode
        : null,
    reviewNotes: claim.reviewNotes,
    hiddenItemDetailsForReviewer: hiddenItemDetails,
    createdAt: claim.createdAt.toISOString(),
    updatedAt: claim.updatedAt.toISOString(),
    item: {
      id: claim.item.id,
      reportCode: claim.item.reportCode,
      title: claim.item.title,
      status: claim.item.status,
      inCollegeCustody: claim.item.inCollegeCustody,
      isHighValue: claim.item.isHighValue,
      categoryName: claim.item.category.name,
      locationName: claim.item.location.name,
    },
    statusHistory: claim.statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function reviewClaim(
  claimId: string,
  reviewerId: string,
  reviewerRole: RoleName,
  input: ReviewClaimInput,
  ctx: { ipAddress?: string | null }
) {
  if (input.status === 'APPROVED') {
    const approved = await approveClaimTransaction({
      claimId,
      reviewerId,
      reviewerRole,
      reviewNotes: input.reviewNotes,
      ipAddress: ctx.ipAddress,
    });

    await prisma.notification.create({
      data: {
        userId: approved.claimantId,
        type: 'CLAIM_APPROVED',
        title: 'Ownership claim approved',
        body: `Your claim (${approved.claimCode}) has been approved. Open CAMPUS FIND to view your collection authorization code.`,
        metadata: { claimId: approved.id, itemId: approved.itemId },
      },
    });

    return approved;
  }

  return prisma.$transaction(async (tx) => {
    const claim = await tx.claim.findUnique({
      where: { id: claimId },
      include: { item: true },
    });
    if (!claim) throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');

    if (claim.claimantId === reviewerId) {
      throw new AppError(403, 'SELF_REVIEW_FORBIDDEN', 'You cannot review your own claim');
    }

    if (!canTransitionClaimStatus(claim.status as ClaimStatus, input.status)) {
      throw new AppError(
        409,
        'INVALID_CLAIM_TRANSITION',
        `Cannot transition claim from ${claim.status} to ${input.status}`
      );
    }

    const updated = await tx.claim.update({
      where: { id: claim.id },
      data: {
        status: input.status,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        reviewNotes: input.reviewNotes,
      },
    });

    await tx.claimStatusHistory.create({
      data: {
        claimId: claim.id,
        fromStatus: claim.status,
        toStatus: input.status,
        changedBy: reviewerId,
        reason: input.reviewNotes,
      },
    });

    const mappedItemStatus: ItemStatus | null =
      input.status === 'UNDER_REVIEW'
        ? 'CLAIM_UNDER_REVIEW'
        : input.status === 'DISPUTED'
          ? 'DISPUTED'
          : input.status === 'REJECTED'
            ? claim.item.inCollegeCustody
              ? 'IN_COLLEGE_CUSTODY'
              : 'REJECTED'
            : null;

    if (
      mappedItemStatus &&
      canTransitionItemStatus(claim.item.status as ItemStatus, mappedItemStatus)
    ) {
      await tx.item.update({
        where: { id: claim.itemId },
        data: { status: mappedItemStatus },
      });
      await tx.itemStatusHistory.create({
        data: {
          itemId: claim.itemId,
          fromStatus: claim.item.status,
          toStatus: mappedItemStatus,
          changedBy: reviewerId,
          reason: `Claim ${claim.claimCode} marked ${input.status}`,
        },
      });
    }

    await tx.notification.create({
      data: {
        userId: claim.claimantId,
        type:
          input.status === 'REJECTED'
            ? 'CLAIM_REJECTED'
            : input.status === 'DISPUTED'
              ? 'CLAIM_DISPUTED'
              : 'CLAIM_UPDATED',
        title: `Claim ${input.status.replace(/_/g, ' ').toLowerCase()}`,
        body: `Your claim (${claim.claimCode}) status is now ${input.status.replace(/_/g, ' ')}.`,
        metadata: { claimId: claim.id, itemId: claim.itemId },
      },
    });

    await recordAuditLog(
      {
        actorId: reviewerId,
        actorRole: reviewerRole,
        action: `CLAIM_${input.status}`,
        entity: 'claim',
        entityId: claim.id,
        metadata: { itemId: claim.itemId },
        ipAddress: ctx.ipAddress ?? null,
      },
      tx
    );

    return updated;
  });
}
