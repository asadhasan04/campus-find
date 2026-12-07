import { Router } from 'express';
import { z } from 'zod';
import { createMisconductSchema } from '@campus-find/validation';
import { recordAuditLog } from '../../lib/audit.js';
import { generateReferenceCode } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import {
  authenticate,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';

export const misconductRouter = Router();

const reviewMisconductSchema = z.object({
  status: z.enum(['INVESTIGATING', 'ESCALATED', 'RESOLVED', 'DISMISSED']),
  moderatorNotes: z.string().trim().min(5).max(2000),
  resolution: z.string().trim().max(2000).optional(),
  restrictAccusedUser: z.boolean().optional().default(false),
});

misconductRouter.post('/', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createMisconductSchema.parse(req.body);
    const reportCode = generateReferenceCode('MSC');

    const report = await prisma.$transaction(async (tx) => {
      const created = await tx.misconductReport.create({
        data: {
          reportCode,
          category: input.category,
          description: input.description,
          reporterId: req.auth!.userId,
          accusedUserId: input.accusedUserId ?? null,
          targetItemId: input.targetItemId ?? null,
          targetClaimId: input.targetClaimId ?? null,
        },
      });

      await recordAuditLog(
        {
          actorId: req.auth!.userId,
          actorRole: req.auth!.role,
          action: 'MISCONDUCT_REPORT_FILED',
          entity: 'misconduct_report',
          entityId: created.id,
          metadata: { reportCode, category: input.category },
          ipAddress: req.ip ?? null,
        },
        tx
      );

      return created;
    });

    res.status(201).json({
      success: true,
      data: {
        id: report.id,
        reportCode: report.reportCode,
        category: report.category,
        status: report.status,
        createdAt: report.createdAt.toISOString(),
      },
      message: `Misconduct report ${report.reportCode} submitted for moderator review`,
    });
  } catch (err) {
    next(err);
  }
});

misconductRouter.get('/my', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const rows = await prisma.misconductReport.findMany({
      where: { reporterId: req.auth!.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        reportCode: r.reportCode,
        category: r.category,
        description: r.description,
        status: r.status,
        resolution: r.resolution,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

misconductRouter.get(
  '/',
  authenticate,
  requireRoles('MODERATOR', 'SUPER_ADMIN'),
  async (req, res, next) => {
    try {
      const status = z
        .enum(['OPEN', 'INVESTIGATING', 'ESCALATED', 'RESOLVED', 'DISMISSED'])
        .optional()
        .parse(req.query.status);

      const rows = await prisma.misconductReport.findMany({
        where: status ? { status } : undefined,
        orderBy: { createdAt: 'desc' },
        include: {
          reporter: { select: { id: true, fullName: true, email: true, department: true } },
          accusedUser: {
            select: { id: true, fullName: true, email: true, isRestricted: true },
          },
        },
        take: 100,
      });

      res.json({
        success: true,
        data: rows.map((r) => ({
          id: r.id,
          reportCode: r.reportCode,
          category: r.category,
          description: r.description,
          status: r.status,
          moderatorNotes: r.moderatorNotes,
          resolution: r.resolution,
          reporter: r.reporter,
          accusedUser: r.accusedUser,
          targetItemId: r.targetItemId,
          targetClaimId: r.targetClaimId,
          createdAt: r.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

misconductRouter.patch(
  '/:id',
  authenticate,
  requireRoles('MODERATOR', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = z.string().uuid('Invalid report ID').parse(req.params.id);
      const input = reviewMisconductSchema.parse(req.body);

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.misconductReport.findUnique({ where: { id } });
        if (!existing) throw new AppError(404, 'MISCONDUCT_NOT_FOUND', 'Report not found');

        const report = await tx.misconductReport.update({
          where: { id: existing.id },
          data: {
            status: input.status,
            moderatorId: req.auth!.userId,
            moderatorNotes: input.moderatorNotes,
            resolution: input.resolution ?? null,
          },
        });

        if (input.restrictAccusedUser && existing.accusedUserId) {
          await tx.user.update({
            where: { id: existing.accusedUserId },
            data: {
              isRestricted: true,
              restrictedReason: `Restricted under misconduct case ${existing.reportCode}`,
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: existing.reporterId,
            type: 'MISCONDUCT_UPDATE',
            title: 'Misconduct complaint updated',
            body: `Your complaint (${existing.reportCode}) status is now ${input.status}.`,
            metadata: { misconductReportId: existing.id },
          },
        });

        await recordAuditLog(
          {
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: `MISCONDUCT_${input.status}`,
            entity: 'misconduct_report',
            entityId: existing.id,
            metadata: {
              restrictAccusedUser: input.restrictAccusedUser,
              accusedUserId: existing.accusedUserId,
            },
            ipAddress: req.ip ?? null,
          },
          tx
        );

        return report;
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);
