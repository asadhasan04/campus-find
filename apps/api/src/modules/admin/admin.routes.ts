import { Router } from 'express';
import { z } from 'zod';
import { canTransitionItemStatus } from '@campus-find/shared';
import type { ItemStatus, RoleName } from '@campus-find/types';
import { recordAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/prisma.js';
import {
  authenticate,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';

export const adminRouter = Router();

const updateRoleSchema = z.object({
  role: z.enum(['STUDENT', 'FACULTY', 'STAFF', 'MODERATOR', 'SUPER_ADMIN']),
});

const restrictionSchema = z.object({
  isRestricted: z.boolean(),
  reason: z.string().trim().min(5, 'Provide a clear reason').max(500),
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(255).optional().nullable(),
  isHighValue: z.boolean().optional().default(false),
});

const locationSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
  building: z.string().trim().max(100).optional().nullable(),
  zone: z.string().trim().max(100).optional().nullable(),
});

const announcementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(500),
});

const updateItemStatusSchema = z.object({
  status: z.enum([
    'REPORTED_LOST',
    'REPORTED_FOUND',
    'AWAITING_DEPOSIT',
    'IN_COLLEGE_CUSTODY',
    'CLAIM_PENDING',
    'CLAIM_UNDER_REVIEW',
    'VERIFIED',
    'RETURNED',
    'DISPUTED',
    'REJECTED',
    'ARCHIVED',
  ]),
  reason: z.string().trim().min(3).max(500),
});

adminRouter.get(
  '/dashboard',
  authenticate,
  requireRoles('STAFF', 'MODERATOR', 'SUPER_ADMIN'),
  async (_req, res, next) => {
    try {
      const [
        totalUsers,
        totalLostReports,
        totalFoundReports,
        itemsInCustody,
        pendingClaims,
        returnedItems,
        openMisconduct,
        disputedReports,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.item.count({ where: { type: 'LOST' } }),
        prisma.item.count({ where: { type: 'FOUND' } }),
        prisma.item.count({ where: { inCollegeCustody: true, status: { not: 'RETURNED' } } }),
        prisma.claim.count({ where: { status: { in: ['PENDING', 'UNDER_REVIEW'] } } }),
        prisma.item.count({ where: { status: 'RETURNED' } }),
        prisma.misconductReport.count({
          where: { status: { in: ['OPEN', 'INVESTIGATING', 'ESCALATED'] } },
        }),
        prisma.item.count({ where: { status: 'DISPUTED' } }),
      ]);

      res.json({
        success: true,
        data: {
          totalUsers,
          totalLostReports,
          totalFoundReports,
          itemsInCustody,
          pendingClaims,
          returnedItems,
          openMisconduct,
          disputedReports,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/users',
  authenticate,
  requireRoles('MODERATOR', 'SUPER_ADMIN'),
  async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const roleFilter = z
        .enum(['STUDENT', 'FACULTY', 'STAFF', 'MODERATOR', 'SUPER_ADMIN'])
        .optional()
        .parse(req.query.role || undefined);

      const users = await prisma.user.findMany({
        where: {
          ...(q
            ? {
                OR: [
                  { fullName: { contains: q, mode: 'insensitive' } },
                  { email: { contains: q, mode: 'insensitive' } },
                  { department: { contains: q, mode: 'insensitive' } },
                ],
              }
            : {}),
          ...(roleFilter ? { role: { name: roleFilter } } : {}),
        },
        include: { role: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      res.json({
        success: true,
        data: users.map((u) => ({
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          department: u.department,
          designation: u.designation,
          role: u.role.name,
          emailVerified: u.emailVerified,
          mfaEnabled: u.mfaEnabled,
          isRestricted: u.isRestricted,
          restrictedReason: u.restrictedReason,
          lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
          createdAt: u.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/users/:id/role',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const targetUserId = z.string().uuid('Invalid user ID').parse(req.params.id);
      const { role: nextRoleName } = updateRoleSchema.parse(req.body);

      if (targetUserId === req.auth!.userId && nextRoleName !== 'SUPER_ADMIN') {
        throw new AppError(
          400,
          'SELF_DEMOTION_FORBIDDEN',
          'Super Admins cannot remove their own SUPER_ADMIN role'
        );
      }

      const [user, role] = await Promise.all([
        prisma.user.findUnique({ where: { id: targetUserId }, include: { role: true } }),
        prisma.role.findUnique({ where: { name: nextRoleName } }),
      ]);

      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
      if (!role) throw new AppError(400, 'ROLE_NOT_FOUND', 'Target role not seeded');

      const updated = await prisma.$transaction(async (tx) => {
        const saved = await tx.user.update({
          where: { id: user.id },
          data: { roleId: role.id },
          include: { role: true },
        });

        await tx.session.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });

        await recordAuditLog(
          {
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: 'ADMIN_USER_ROLE_CHANGED',
            entity: 'user',
            entityId: user.id,
            metadata: { fromRole: user.role.name, toRole: nextRoleName },
            ipAddress: req.ip ?? null,
          },
          tx
        );

        return saved;
      });

      res.json({
        success: true,
        data: { id: updated.id, role: updated.role.name },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/users/:id/restriction',
  authenticate,
  requireRoles('MODERATOR', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const targetUserId = z.string().uuid('Invalid user ID').parse(req.params.id);
      const { isRestricted, reason } = restrictionSchema.parse(req.body);

      if (targetUserId === req.auth!.userId) {
        throw new AppError(400, 'SELF_RESTRICTION_FORBIDDEN', 'You cannot restrict your own account');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: targetUserId },
          data: {
            isRestricted,
            restrictedReason: isRestricted ? reason : null,
          },
        });

        if (isRestricted) {
          await tx.session.updateMany({
            where: { userId: targetUserId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }

        await recordAuditLog(
          {
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: isRestricted ? 'USER_ACCOUNT_RESTRICTED' : 'USER_RESTRICTION_LIFTED',
            entity: 'user',
            entityId: targetUserId,
            metadata: { reason },
            ipAddress: req.ip ?? null,
          },
          tx
        );

        return user;
      });

      res.json({
        success: true,
        data: { id: updated.id, isRestricted: updated.isRestricted },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/items',
  authenticate,
  requireRoles('STAFF', 'MODERATOR', 'SUPER_ADMIN'),
  async (_req, res, next) => {
    try {
      const items = await prisma.item.findMany({
        orderBy: { reportedAt: 'desc' },
        include: {
          category: true,
          location: true,
          reporter: { select: { id: true, fullName: true, department: true } },
        },
        take: 100,
      });

      res.json({
        success: true,
        data: items.map((i) => ({
          id: i.id,
          reportCode: i.reportCode,
          type: i.type,
          title: i.title,
          status: i.status,
          inCollegeCustody: i.inCollegeCustody,
          isHighValue: i.isHighValue,
          categoryName: i.category.name,
          locationName: i.location.name,
          reporterName: i.reporter.fullName,
          reportedAt: i.reportedAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/items/:id/status',
  authenticate,
  requireRoles('MODERATOR', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const itemId = z.string().uuid('Invalid item ID').parse(req.params.id);
      const { status: nextStatus, reason } = updateItemStatusSchema.parse(req.body);

      const updated = await prisma.$transaction(async (tx) => {
        const item = await tx.item.findUnique({ where: { id: itemId } });
        if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Item not found');

        if (!canTransitionItemStatus(item.status as ItemStatus, nextStatus)) {
          throw new AppError(
            409,
            'INVALID_ITEM_TRANSITION',
            `Cannot transition item from ${item.status} to ${nextStatus}`
          );
        }

        const saved = await tx.item.update({
          where: { id: item.id },
          data: { status: nextStatus },
        });

        await tx.itemStatusHistory.create({
          data: {
            itemId: item.id,
            fromStatus: item.status,
            toStatus: nextStatus,
            changedBy: req.auth!.userId,
            reason,
          },
        });

        await recordAuditLog(
          {
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: 'ADMIN_ITEM_STATUS_UPDATED',
            entity: 'item',
            entityId: item.id,
            metadata: { fromStatus: item.status, toStatus: nextStatus, reason },
            ipAddress: req.ip ?? null,
          },
          tx
        );

        return saved;
      });

      res.json({ success: true, data: { id: updated.id, status: updated.status } });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/categories',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = categorySchema.parse(req.body);
      const created = await prisma.category.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description ?? null,
          isHighValue: input.isHighValue,
        },
      });
      await recordAuditLog({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_CATEGORY_CREATED',
        entity: 'category',
        entityId: created.id,
        ipAddress: req.ip ?? null,
      });
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/locations',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = locationSchema.parse(req.body);
      const created = await prisma.location.create({
        data: {
          name: input.name,
          slug: input.slug,
          building: input.building ?? null,
          zone: input.zone ?? null,
        },
      });
      await recordAuditLog({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_LOCATION_CREATED',
        entity: 'location',
        entityId: created.id,
        ipAddress: req.ip ?? null,
      });
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/announcements',
  authenticate,
  requireRoles('MODERATOR', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = announcementSchema.parse(req.body);
      const activeUsers = await prisma.user.findMany({
        where: { emailVerified: true, isRestricted: false },
        select: { id: true },
      });

      if (activeUsers.length > 0) {
        await prisma.notification.createMany({
          data: activeUsers.map((u) => ({
            userId: u.id,
            type: 'ADMIN_ANNOUNCEMENT',
            title: input.title,
            body: input.body,
          })),
        });
      }

      await recordAuditLog({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_ANNOUNCEMENT_BROADCAST',
        entity: 'notification',
        metadata: { recipientCount: activeUsers.length, title: input.title },
        ipAddress: req.ip ?? null,
      });

      res.status(201).json({
        success: true,
        data: { recipientCount: activeUsers.length },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/analytics',
  authenticate,
  requireRoles('STAFF', 'MODERATOR', 'SUPER_ADMIN'),
  async (_req, res, next) => {
    try {
      const [items, pendingClaims] = await Promise.all([
        prisma.item.findMany({
          select: {
            type: true,
            status: true,
            reportedAt: true,
            updatedAt: true,
            category: { select: { name: true } },
            location: { select: { name: true } },
          },
        }),
        prisma.claim.count({ where: { status: { in: ['PENDING', 'UNDER_REVIEW'] } } }),
      ]);

      const monthlyMap = new Map<string, { lost: number; found: number; returned: number }>();
      const categoryCounts = new Map<string, number>();
      const locationCounts = new Map<string, number>();
      let recoveryHoursSum = 0;
      let recoveredCount = 0;

      for (const item of items) {
        const month = item.reportedAt.toISOString().slice(0, 7);
        const bucket = monthlyMap.get(month) ?? { lost: 0, found: 0, returned: 0 };
        if (item.type === 'LOST') {
          bucket.lost++;
          categoryCounts.set(
            item.category.name,
            (categoryCounts.get(item.category.name) ?? 0) + 1
          );
        } else {
          bucket.found++;
        }
        if (item.status === 'RETURNED') {
          bucket.returned++;
          recoveredCount++;
          recoveryHoursSum +=
            Math.max(0, item.updatedAt.getTime() - item.reportedAt.getTime()) / 3_600_000;
        }
        monthlyMap.set(month, bucket);

        locationCounts.set(
          item.location.name,
          (locationCounts.get(item.location.name) ?? 0) + 1
        );
      }

      const byMonth = Array.from(monthlyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([month, counts]) => ({ month, ...counts }));

      const topCategories = Array.from(categoryCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, count]) => ({ name, count }));

      const topLocations = Array.from(locationCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, count]) => ({ name, count }));

      res.json({
        success: true,
        data: {
          byMonth,
          topCategories,
          topLocations,
          averageRecoveryHours:
            recoveredCount > 0 ? Number((recoveryHoursSum / recoveredCount).toFixed(1)) : 0,
          totalRecovered: recoveredCount,
          pendingClaims,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/audit-logs',
  authenticate,
  requireRoles('MODERATOR', 'SUPER_ADMIN'),
  async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page || 1));
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 40)));
      const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
      const skip = (page - 1) * limit;

      const where = actionFilter
        ? { action: { contains: actionFilter, mode: 'insensitive' as const } }
        : undefined;

      const [total, logs] = await Promise.all([
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          include: {
            actor: { select: { id: true, fullName: true, email: true } },
          },
          skip,
          take: limit,
        }),
      ]);

      res.json({
        success: true,
        data: logs.map((l) => ({
          id: l.id,
          action: l.action,
          entity: l.entity,
          entityId: l.entityId,
          actorRole: l.actorRole,
          actor: l.actor,
          status: l.status,
          entryHashPrefix: l.entryHash ? l.entryHash.slice(0, 12) : null,
          ipAddress: l.ipAddress,
          createdAt: l.createdAt.toISOString(),
        })),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/security',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  async (_req, res, next) => {
    try {
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [
        lockedAccounts,
        restrictedAccounts,
        activeSessions,
        failedLogins24h,
        tokenReuseAlerts24h,
        adminsWithoutMfa,
      ] = await Promise.all([
        prisma.user.count({ where: { lockedUntil: { gt: new Date() } } }),
        prisma.user.count({ where: { isRestricted: true } }),
        prisma.session.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } }),
        prisma.auditLog.count({
          where: {
            action: { in: ['AUTH_LOGIN_FAILED', 'AUTH_ACCOUNT_LOCKED'] },
            createdAt: { gte: since24h },
          },
        }),
        prisma.auditLog.count({
          where: {
            action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
            createdAt: { gte: since24h },
          },
        }),
        prisma.user.count({
          where: {
            role: { name: { in: ['SUPER_ADMIN', 'MODERATOR', 'STAFF'] } },
            mfaEnabled: false,
          },
        }),
      ]);

      res.json({
        success: true,
        data: {
          lockedAccounts,
          restrictedAccounts,
          activeSessions,
          failedLogins24h,
          tokenReuseAlerts24h,
          privilegedAccountsWithoutMfa: adminsWithoutMfa,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/settings',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  async (_req, res, next) => {
    try {
      const settings = await prisma.platformSetting.findMany({
        orderBy: { key: 'asc' },
      });
      res.json({ success: true, data: settings });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/settings/:key',
  authenticate,
  requireRoles('SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const key = z.string().trim().min(2).max(80).parse(req.params.key);
      const { value, description } = z
        .object({
          value: z.record(z.unknown()),
          description: z.string().max(255).optional(),
        })
        .parse(req.body);

      const updated = await prisma.platformSetting.upsert({
        where: { key },
        update: {
          value: value as object,
          ...(description ? { description } : {}),
        },
        create: {
          key,
          value: value as object,
          description: description ?? null,
        },
      });

      await recordAuditLog({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_SETTING_UPDATED',
        entity: 'platform_setting',
        entityId: key,
        ipAddress: req.ip ?? null,
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);
