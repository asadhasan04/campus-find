import { Router } from 'express';
import { z } from 'zod';
import { recordAuditLog } from '../../lib/audit.js';
import { generateReferenceCode } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate, type AuthenticatedRequest } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';

export const messagesRouter = Router();

const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(1000),
});

async function assertClaimMessageAccess(
  claimId: string,
  userId: string,
  role: string
) {
  const claim = await prisma.claim.findUnique({
    where: { id: claimId },
    include: { item: true },
  });
  if (!claim) {
    throw new AppError(404, 'CLAIM_NOT_FOUND', 'Claim not found');
  }

  const isPrivileged =
    role === 'STAFF' || role === 'MODERATOR' || role === 'SUPER_ADMIN';
  const isClaimant = claim.claimantId === userId;
  const isFinder = claim.item.reporterId === userId;

  if (!isPrivileged && !isClaimant && !isFinder) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Only claim participants or authorized staff can access claim messages'
    );
  }

  return claim;
}

messagesRouter.get(
  '/claims/:id/messages',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const claimId = z.string().uuid('Invalid claim ID').parse(req.params.id);
      await assertClaimMessageAccess(claimId, req.auth!.userId, req.auth!.role);

      const rows = await prisma.message.findMany({
        where: { claimId },
        orderBy: { createdAt: 'asc' },
        include: {
          sender: { select: { id: true, fullName: true, role: { select: { name: true } } } },
        },
        take: 200,
      });

      res.json({
        success: true,
        data: rows.map((m) => ({
          id: m.id,
          claimId: m.claimId,
          senderId: m.senderId,
          senderName: m.sender.fullName,
          senderRole: m.sender.role.name,
          body: m.body,
          isFlagged: m.isFlagged,
          createdAt: m.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

messagesRouter.post(
  '/claims/:id/messages',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const claimId = z.string().uuid('Invalid claim ID').parse(req.params.id);
      const claim = await assertClaimMessageAccess(
        claimId,
        req.auth!.userId,
        req.auth!.role
      );
      const { body } = sendMessageSchema.parse(req.body);

      const message = await prisma.message.create({
        data: {
          claimId: claim.id,
          senderId: req.auth!.userId,
          body,
        },
        include: {
          sender: { select: { id: true, fullName: true, role: { select: { name: true } } } },
        },
      });

      res.status(201).json({
        success: true,
        data: {
          id: message.id,
          claimId: message.claimId,
          senderId: message.senderId,
          senderName: message.sender.fullName,
          senderRole: message.sender.role.name,
          body: message.body,
          isFlagged: message.isFlagged,
          createdAt: message.createdAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

messagesRouter.post(
  '/messages/:id/report',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const messageId = z.string().uuid('Invalid message ID').parse(req.params.id);
      const { reason } = z
        .object({ reason: z.string().trim().min(5).max(500).optional() })
        .parse(req.body ?? {});

      const msg = await prisma.message.findUnique({
        where: { id: messageId },
        include: { claim: true },
      });
      if (!msg) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');

      await assertClaimMessageAccess(msg.claimId, req.auth!.userId, req.auth!.role);

      const reportCode = generateReferenceCode('MSC');
      await prisma.$transaction(async (tx) => {
        await tx.message.update({
          where: { id: msg.id },
          data: { isFlagged: true },
        });

        await tx.misconductReport.create({
          data: {
            reportCode,
            category: 'SUSPICIOUS_BEHAVIOUR',
            description:
              reason ||
              `Flagged claim message (${msg.id}): "${msg.body.slice(0, 200)}"`,
            reporterId: req.auth!.userId,
            accusedUserId: msg.senderId,
            targetClaimId: msg.claimId,
            targetItemId: msg.claim.itemId,
          },
        });

        await recordAuditLog(
          {
            actorId: req.auth!.userId,
            actorRole: req.auth!.role,
            action: 'MESSAGE_REPORTED_MISCONDUCT',
            entity: 'message',
            entityId: msg.id,
            metadata: { reportCode, claimId: msg.claimId },
            ipAddress: req.ip ?? null,
          },
          tx
        );
      });

      res.status(201).json({
        success: true,
        data: { flagged: true, misconductReportCode: reportCode },
      });
    } catch (err) {
      next(err);
    }
  }
);
