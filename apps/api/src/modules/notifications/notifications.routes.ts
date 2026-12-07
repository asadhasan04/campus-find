import { Router } from 'express';
import { z } from 'zod';
import { recordAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate, type AuthenticatedRequest } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';

export const notificationsRouter = Router();

const deviceTokenSchema = z.object({
  platform: z.enum(['android', 'ios', 'web']),
  token: z.string().trim().min(10).max(512),
});

const preferencesSchema = z.object({
  possibleMatches: z.boolean().optional(),
  announcements: z.boolean().optional(),
  handoverReminders: z.boolean().optional(),
});

notificationsRouter.get('/', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const skip = (page - 1) * limit;

    const [total, unreadCount, items] = await Promise.all([
      prisma.notification.count({ where: { userId: req.auth!.userId } }),
      prisma.notification.count({ where: { userId: req.auth!.userId, isRead: false } }),
      prisma.notification.findMany({
        where: { userId: req.auth!.userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    res.json({
      success: true,
      data: {
        unreadCount,
        notifications: items.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          metadata: n.metadata,
          isRead: n.isRead,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
      },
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
});

notificationsRouter.patch('/read-all', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.auth!.userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    res.json({ success: true, data: { allRead: true } });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.patch('/:id/read', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = z.string().uuid('Invalid notification ID').parse(req.params.id);
    const existing = await prisma.notification.findFirst({
      where: { id, userId: req.auth!.userId },
    });

    if (!existing) {
      throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
    }

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true, readAt: existing.readAt ?? new Date() },
    });

    res.json({
      success: true,
      data: {
        id: updated.id,
        isRead: updated.isRead,
        readAt: updated.readAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post(
  '/device-tokens',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = deviceTokenSchema.parse(req.body);
      const record = await prisma.deviceToken.upsert({
        where: { token: input.token },
        update: {
          userId: req.auth!.userId,
          platform: input.platform,
          isActive: true,
          lastUsedAt: new Date(),
        },
        create: {
          userId: req.auth!.userId,
          platform: input.platform,
          token: input.token,
          isActive: true,
        },
      });

      await recordAuditLog({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'PUSH_DEVICE_TOKEN_REGISTERED',
        entity: 'device_token',
        entityId: record.id,
        metadata: { platform: input.platform },
        ipAddress: req.ip ?? null,
      });

      res.status(201).json({
        success: true,
        data: { id: record.id, platform: record.platform, isActive: record.isActive },
      });
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.delete(
  '/device-tokens',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { token } = z.object({ token: z.string().min(10) }).parse(req.body);
      await prisma.deviceToken.updateMany({
        where: { userId: req.auth!.userId, token },
        data: { isActive: false },
      });
      res.json({ success: true, data: { unregistered: true } });
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.patch(
  '/preferences',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const prefs = preferencesSchema.parse(req.body);
      const user = await prisma.user.findUnique({
        where: { id: req.auth!.userId },
        select: { notificationPrefs: true },
      });

      const merged = {
        possibleMatches: true,
        announcements: true,
        handoverReminders: true,
        ...((user?.notificationPrefs as Record<string, boolean> | null) ?? {}),
        ...prefs,
      };

      await prisma.user.update({
        where: { id: req.auth!.userId },
        data: { notificationPrefs: merged },
      });

      res.json({ success: true, data: merged });
    } catch (err) {
      next(err);
    }
  }
);
