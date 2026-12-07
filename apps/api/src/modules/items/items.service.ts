import type { ItemStatus, Prisma } from '@prisma/client';
import {
  canTransitionItemStatus,
  computeItemMatchScore,
  DEFAULT_MATCH_THRESHOLD,
  DEFAULT_MATCH_WEIGHTS,
  MATCH_DISCLAIMER,
  type MatchWeights,
} from '@campus-find/shared';
import type {
  MatchResultDTO,
  PublicItemDTO,
  RoleName,
} from '@campus-find/types';
import type {
  CreateFoundItemInput,
  CreateLostItemInput,
  ItemSearchQuery,
} from '@campus-find/validation';
import { recordAuditLog } from '../../lib/audit.js';
import { encryptSensitiveText, generateReferenceCode } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import { stripExifAndStoreImage } from '../../lib/storage.js';
import { AppError } from '../../middleware/errorHandler.js';

const ITEM_PUBLIC_INCLUDE = {
  category: true,
  location: true,
  reporter: {
    select: {
      id: true,
      fullName: true,
      department: true,
    },
  },
  images: {
    where: { visibility: 'PUBLIC' as const },
    orderBy: { sortOrder: 'asc' as const },
  },
} as const;

type ItemWithPublicRelations = Prisma.ItemGetPayload<{
  include: typeof ITEM_PUBLIC_INCLUDE;
}>;

export function toPublicItemDTO(item: ItemWithPublicRelations): PublicItemDTO {
  return {
    id: item.id,
    reportCode: item.reportCode,
    type: item.type,
    title: item.title,
    description: item.description,
    status: item.status,
    inCollegeCustody: item.inCollegeCustody,
    isHighValue: item.isHighValue,
    category: {
      id: item.category.id,
      name: item.category.name,
      slug: item.category.slug,
      description: item.category.description,
      isHighValue: item.category.isHighValue,
    },
    location: {
      id: item.location.id,
      name: item.location.name,
      slug: item.location.slug,
      building: item.location.building,
      zone: item.location.zone,
    },
    occurredAt: item.occurredAt.toISOString(),
    reportedAt: item.reportedAt.toISOString(),
    contactPreference: item.contactPreference,
    images: item.images.map((img) => ({
      id: img.id,
      visibility: img.visibility,
      url: img.url,
      thumbnailUrl: img.thumbnailUrl,
      sortOrder: img.sortOrder,
    })),
    reporterSummary: {
      id: item.reporter.id,
      displayName: item.reporter.fullName,
      department: item.reporter.department,
    },
  };
}

export async function createLostItem(
  userId: string,
  role: RoleName,
  input: CreateLostItemInput,
  ctx: { ipAddress?: string | null; userAgent?: string | null }
): Promise<PublicItemDTO> {
  const [category, location] = await Promise.all([
    prisma.category.findUnique({ where: { id: input.categoryId, isActive: true } }),
    prisma.location.findUnique({ where: { id: input.locationId, isActive: true } }),
  ]);

  if (!category) throw new AppError(400, 'INVALID_CATEGORY', 'Selected category is invalid');
  if (!location) throw new AppError(400, 'INVALID_LOCATION', 'Selected campus location is invalid');

  const reportCode = generateReferenceCode('LST');
  const hiddenEncrypted = input.hiddenIdentifyingDetails
    ? encryptSensitiveText(input.hiddenIdentifyingDetails)
    : null;

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.item.create({
      data: {
        reportCode,
        type: 'LOST',
        title: input.title,
        description: input.description,
        hiddenIdentifyingEncrypted: hiddenEncrypted,
        status: 'REPORTED_LOST',
        inCollegeCustody: false,
        isHighValue: Boolean(input.isHighValue || category.isHighValue),
        contactPreference: input.contactPreference,
        occurredAt: new Date(input.occurredAt),
        reporterId: userId,
        categoryId: category.id,
        locationId: location.id,
      },
      include: ITEM_PUBLIC_INCLUDE,
    });

    await tx.itemStatusHistory.create({
      data: {
        itemId: item.id,
        fromStatus: null,
        toStatus: 'REPORTED_LOST',
        changedBy: userId,
        reason: 'Lost item report submitted',
      },
    });

    await recordAuditLog(
      {
        actorId: userId,
        actorRole: role,
        action: 'ITEM_LOST_REPORTED',
        entity: 'item',
        entityId: item.id,
        metadata: { reportCode, categoryId: category.id, locationId: location.id },
        ...ctx,
      },
      tx
    );

    return item;
  });

  // Non-blocking background matching so report creation returns immediately
  queueMicrotask(() => {
    void runMatchingForItem(created.id).catch((err) =>
      console.error('Background item matching failed:', err)
    );
  });

  return toPublicItemDTO(created);
}

export async function createFoundItem(
  userId: string,
  role: RoleName,
  input: CreateFoundItemInput,
  ctx: { ipAddress?: string | null; userAgent?: string | null }
): Promise<PublicItemDTO> {
  const [category, location] = await Promise.all([
    prisma.category.findUnique({ where: { id: input.categoryId, isActive: true } }),
    prisma.location.findUnique({ where: { id: input.locationId, isActive: true } }),
  ]);

  if (!category) throw new AppError(400, 'INVALID_CATEGORY', 'Selected category is invalid');
  if (!location) throw new AppError(400, 'INVALID_LOCATION', 'Selected campus location is invalid');

  // Important: Found reports NEVER enter IN_COLLEGE_CUSTODY until staff physically confirm intake.
  const initialStatus: ItemStatus =
    input.custodySituation === 'WITH_FINDER' ? 'REPORTED_FOUND' : 'AWAITING_DEPOSIT';

  const reportCode = generateReferenceCode('FND');
  const hiddenEncrypted = input.hiddenIdentifyingDetails
    ? encryptSensitiveText(input.hiddenIdentifyingDetails)
    : null;

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.item.create({
      data: {
        reportCode,
        type: 'FOUND',
        title: input.title,
        description: input.description,
        hiddenIdentifyingEncrypted: hiddenEncrypted,
        status: initialStatus,
        inCollegeCustody: false,
        isHighValue: Boolean(input.isHighValue || category.isHighValue),
        contactPreference:
          input.custodySituation === 'WITH_FINDER' ? 'IN_APP_ONLY' : 'OFFICE_HANDOVER',
        occurredAt: new Date(input.occurredAt),
        reporterId: userId,
        categoryId: category.id,
        locationId: location.id,
      },
      include: ITEM_PUBLIC_INCLUDE,
    });

    await tx.itemStatusHistory.create({
      data: {
        itemId: item.id,
        fromStatus: null,
        toStatus: initialStatus,
        changedBy: userId,
        reason: `Found item reported (${input.custodySituation})`,
      },
    });

    await recordAuditLog(
      {
        actorId: userId,
        actorRole: role,
        action: 'ITEM_FOUND_REPORTED',
        entity: 'item',
        entityId: item.id,
        metadata: {
          reportCode,
          initialStatus,
          custodySituation: input.custodySituation,
        },
        ...ctx,
      },
      tx
    );

    return item;
  });

  queueMicrotask(() => {
    void runMatchingForItem(created.id).catch((err) =>
      console.error('Background item matching failed:', err)
    );
  });

  return toPublicItemDTO(created);
}

export async function runMatchingForItem(itemId: string): Promise<number> {
  const sourceItem = await prisma.item.findUnique({
    where: { id: itemId },
    include: { location: true },
  });
  if (!sourceItem || sourceItem.status === 'RETURNED' || sourceItem.status === 'ARCHIVED') {
    return 0;
  }

  const setting = await prisma.platformSetting.findUnique({
    where: { key: 'matching.config' },
  });
  const cfg = (setting?.value as { weights?: MatchWeights; threshold?: number } | null) ?? null;
  const weights = cfg?.weights ?? DEFAULT_MATCH_WEIGHTS;
  const threshold = cfg?.threshold ?? DEFAULT_MATCH_THRESHOLD;

  const oppositeType = sourceItem.type === 'LOST' ? 'FOUND' : 'LOST';
  const candidates = await prisma.item.findMany({
    where: {
      type: oppositeType,
      status: { notIn: ['RETURNED', 'REJECTED', 'ARCHIVED'] },
      reporterId: { not: sourceItem.reporterId },
    },
    include: { location: true },
    orderBy: { reportedAt: 'desc' },
    take: 150,
  });

  let matchCount = 0;
  for (const candidate of candidates) {
    const lost = sourceItem.type === 'LOST' ? sourceItem : candidate;
    const found = sourceItem.type === 'FOUND' ? sourceItem : candidate;

    const { score, breakdown } = computeItemMatchScore(
      {
        title: lost.title,
        description: lost.description,
        categoryId: lost.categoryId,
        locationId: lost.locationId,
        locationZone: lost.location.zone,
        occurredAt: lost.occurredAt,
      },
      {
        title: found.title,
        description: found.description,
        categoryId: found.categoryId,
        locationId: found.locationId,
        locationZone: found.location.zone,
        occurredAt: found.occurredAt,
      },
      weights
    );

    if (score >= threshold) {
      await prisma.match.upsert({
        where: {
          lostItemId_foundItemId: {
            lostItemId: lost.id,
            foundItemId: found.id,
          },
        },
        update: {
          score,
          breakdown: breakdown as unknown as Prisma.InputJsonValue,
        },
        create: {
          lostItemId: lost.id,
          foundItemId: found.id,
          score,
          breakdown: breakdown as unknown as Prisma.InputJsonValue,
        },
      });

      // Notify the lost-item owner without exposing sensitive item details on lock screens
      await prisma.notification.create({
        data: {
          userId: lost.reporterId,
          type: 'POSSIBLE_MATCH',
          title: 'Possible match found on CAMPUS FIND',
          body: `A recently reported item may match your report (${lost.reportCode}). Open the app to review details.`,
          metadata: {
            lostItemId: lost.id,
            foundItemId: found.id,
            score,
          },
        },
      });

      matchCount++;
    }
  }

  return matchCount;
}

export async function searchItems(query: ItemSearchQuery) {
  const where: Prisma.ItemWhereInput = {
    status: query.status
      ? query.status
      : { notIn: ['REJECTED', 'ARCHIVED'] },
  };

  if (query.type) where.type = query.type;
  if (query.categoryId) where.categoryId = query.categoryId;
  if (query.locationId) where.locationId = query.locationId;
  if (query.inCustodyOnly) where.inCollegeCustody = true;

  if (query.dateFrom || query.dateTo) {
    where.occurredAt = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(`${query.dateTo}T23:59:59.999Z`) } : {}),
    };
  }

  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: 'insensitive' } },
      { description: { contains: query.q, mode: 'insensitive' } },
      { reportCode: { contains: query.q, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [total, rows] = await Promise.all([
    prisma.item.count({ where }),
    prisma.item.findMany({
      where,
      include: ITEM_PUBLIC_INCLUDE,
      orderBy:
        query.sort === 'relevance' && query.q
          ? [{ inCollegeCustody: 'desc' }, { reportedAt: 'desc' }]
          : [{ reportedAt: 'desc' }],
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items: rows.map(toPublicItemDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getMyItems(userId: string, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  const [total, rows] = await Promise.all([
    prisma.item.count({ where: { reporterId: userId } }),
    prisma.item.findMany({
      where: { reporterId: userId },
      include: ITEM_PUBLIC_INCLUDE,
      orderBy: { reportedAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  return {
    items: rows.map(toPublicItemDTO),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getPublicItemById(itemId: string) {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    include: {
      ...ITEM_PUBLIC_INCLUDE,
      statusHistory: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          reason: true,
          createdAt: true,
        },
      },
    },
  });

  if (!item) {
    throw new AppError(404, 'ITEM_NOT_FOUND', 'Item report not found');
  }

  return {
    ...toPublicItemDTO(item),
    statusHistory: item.statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      reason: h.reason,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}

export async function getMatchesForItem(
  itemId: string,
  requesterId: string,
  requesterRole: RoleName
): Promise<MatchResultDTO[]> {
  const item = await prisma.item.findUnique({ where: { id: itemId } });
  if (!item) {
    throw new AppError(404, 'ITEM_NOT_FOUND', 'Item report not found');
  }

  const isPrivileged =
    requesterRole === 'STAFF' ||
    requesterRole === 'MODERATOR' ||
    requesterRole === 'SUPER_ADMIN';

  if (item.reporterId !== requesterId && !isPrivileged) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Only the report owner or authorized staff can view suggested matches'
    );
  }

  const matches = await prisma.match.findMany({
    where:
      item.type === 'LOST'
        ? { lostItemId: item.id, dismissed: false }
        : { foundItemId: item.id, dismissed: false },
    orderBy: { score: 'desc' },
    include: {
      lostItem: { include: ITEM_PUBLIC_INCLUDE },
      foundItem: { include: ITEM_PUBLIC_INCLUDE },
    },
    take: 15,
  });

  return matches.map((m) => ({
    id: m.id,
    lostItemId: m.lostItemId,
    foundItemId: m.foundItemId,
    score: m.score,
    breakdown: m.breakdown as unknown as MatchResultDTO['breakdown'],
    disclaimer: MATCH_DISCLAIMER,
    candidateItem: toPublicItemDTO(item.type === 'LOST' ? m.foundItem : m.lostItem),
    createdAt: m.createdAt.toISOString(),
  }));
}

export async function addItemImages(params: {
  itemId: string;
  userId: string;
  role: RoleName;
  files: Express.Multer.File[];
  visibility: 'PUBLIC' | 'PRIVATE_EVIDENCE';
  ipAddress?: string | null;
}) {
  const item = await prisma.item.findUnique({ where: { id: params.itemId } });
  if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item report not found');

  const isPrivileged = params.role === 'STAFF' || params.role === 'SUPER_ADMIN';
  if (item.reporterId !== params.userId && !isPrivileged) {
    throw new AppError(403, 'FORBIDDEN', 'Only the reporter or office staff can upload photos');
  }

  if (params.files.length === 0) {
    throw new AppError(400, 'NO_FILES_PROVIDED', 'Attach at least one valid image file');
  }

  const existingCount = await prisma.itemImage.count({ where: { itemId: item.id } });
  if (existingCount + params.files.length > 5) {
    throw new AppError(400, 'TOO_MANY_IMAGES', 'Maximum 5 images allowed per report');
  }

  const createdImages = [];
  for (let i = 0; i < params.files.length; i++) {
    const file = params.files[i];
    const stored = await stripExifAndStoreImage({
      buffer: file.buffer,
      mimeType: file.mimetype,
      visibility: params.visibility,
      folder: `items/${item.id}`,
    });

    const row = await prisma.itemImage.create({
      data: {
        itemId: item.id,
        visibility: stored.visibility,
        storageKey: stored.storageKey,
        url: stored.publicUrl,
        thumbnailUrl: stored.publicUrl,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        exifStripped: true,
        sortOrder: existingCount + i,
      },
    });
    createdImages.push(row);
  }

  await recordAuditLog({
    actorId: params.userId,
    actorRole: params.role,
    action: 'ITEM_IMAGES_UPLOADED',
    entity: 'item',
    entityId: item.id,
    metadata: { count: createdImages.length, visibility: params.visibility },
    ipAddress: params.ipAddress ?? null,
  });

  return createdImages;
}

export async function archiveItem(
  itemId: string,
  userId: string,
  role: RoleName,
  ctx: { ipAddress?: string | null; userAgent?: string | null }
) {
  const item = await prisma.item.findUnique({ where: { id: itemId } });
  if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item report not found');

  if (item.reporterId !== userId && role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'You can only archive your own reports');
  }

  if (!canTransitionItemStatus(item.status, 'ARCHIVED')) {
    throw new AppError(
      409,
      'INVALID_ITEM_TRANSITION',
      `Items in status ${item.status} cannot be archived directly`
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.item.update({
      where: { id: item.id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    });

    await tx.itemStatusHistory.create({
      data: {
        itemId: item.id,
        fromStatus: item.status,
        toStatus: 'ARCHIVED',
        changedBy: userId,
        reason: 'Report archived',
      },
    });

    await recordAuditLog(
      {
        actorId: userId,
        actorRole: role,
        action: 'ITEM_ARCHIVED',
        entity: 'item',
        entityId: item.id,
        ...ctx,
      },
      tx
    );
  });

  return { archived: true };
}
