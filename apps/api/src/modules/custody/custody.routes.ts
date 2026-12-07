import { Router } from 'express';
import { z } from 'zod';
import { custodyHandoverSchema, custodyIntakeSchema } from '@campus-find/validation';
import { decryptSensitiveText } from '../../lib/crypto.js';
import { prisma } from '../../lib/prisma.js';
import {
  authenticate,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middleware/auth.js';
import {
  handoverItemTransaction,
  intakeItemToCustodyTransaction,
} from './custody-transactions.js';

export const custodyRouter = Router();

custodyRouter.get(
  '/',
  authenticate,
  requireRoles('STAFF', 'SUPER_ADMIN'),
  async (req, res, next) => {
    try {
      const status = z
        .enum([
          'AWAITING_DEPOSIT',
          'IN_CUSTODY',
          'RELEASE_AUTHORIZED',
          'RETURNED',
          'ARCHIVED',
        ])
        .optional()
        .parse(req.query.status);

      const records = await prisma.custodyRecord.findMany({
        where: status ? { status } : undefined,
        orderBy: { receivedAt: 'desc' },
        include: {
          item: {
            include: { category: true, location: true },
          },
          receivedBy: { select: { id: true, fullName: true } },
          releasedBy: { select: { id: true, fullName: true } },
          claim: { select: { id: true, claimCode: true, status: true } },
        },
        take: 100,
      });

      res.json({
        success: true,
        data: records.map((r) => ({
          id: r.id,
          custodyCode: r.custodyCode,
          itemId: r.itemId,
          status: r.status,
          storageReference: decryptSensitiveText(r.storageReferenceEncrypted),
          twoPersonRequired: r.twoPersonRequired,
          intakeNotes: r.intakeNotes,
          handoverNotes: r.handoverNotes,
          receivedAt: r.receivedAt.toISOString(),
          releasedAt: r.releasedAt?.toISOString() ?? null,
          receivedBy: r.receivedBy,
          releasedBy: r.releasedBy,
          claim: r.claim,
          item: {
            id: r.item.id,
            reportCode: r.item.reportCode,
            title: r.item.title,
            status: r.item.status,
            isHighValue: r.item.isHighValue,
            categoryName: r.item.category.name,
            locationName: r.item.location.name,
          },
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

custodyRouter.post(
  '/',
  authenticate,
  requireRoles('STAFF', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = custodyIntakeSchema.parse(req.body);
      const custody = await intakeItemToCustodyTransaction({
        itemId: input.itemId,
        staffId: req.auth!.userId,
        staffRole: req.auth!.role,
        storageReference: input.storageReference,
        twoPersonRequired: input.twoPersonRequired,
        intakeNotes: input.intakeNotes,
        ipAddress: req.ip ?? null,
      });

      const item = await prisma.item.findUnique({ where: { id: input.itemId } });
      if (item) {
        await prisma.notification.create({
          data: {
            userId: item.reporterId,
            type: 'CUSTODY_CONFIRMED',
            title: 'Found item received at College Office',
            body: `Your reported item (${item.reportCode}) is now in official college custody (${custody.custodyCode}).`,
            metadata: { itemId: item.id, custodyCode: custody.custodyCode },
          },
        });
      }

      res.status(201).json({
        success: true,
        data: {
          id: custody.id,
          custodyCode: custody.custodyCode,
          itemId: custody.itemId,
          status: custody.status,
          twoPersonRequired: custody.twoPersonRequired,
          receivedAt: custody.receivedAt.toISOString(),
        },
        message: `Custody record ${custody.custodyCode} confirmed`,
      });
    } catch (err) {
      next(err);
    }
  }
);

custodyRouter.post(
  '/handover',
  authenticate,
  requireRoles('STAFF', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = custodyHandoverSchema.parse(req.body);
      const updated = await handoverItemTransaction({
        claimId: input.claimId,
        collectionAuthCode: input.collectionAuthCode,
        releasedById: req.auth!.userId,
        releasedByRole: req.auth!.role,
        secondVerifierStaffId: input.secondVerifierStaffId,
        handoverNotes: input.handoverNotes,
        ipAddress: req.ip ?? null,
      });

      const claim = await prisma.claim.findUnique({ where: { id: input.claimId } });
      if (claim) {
        await prisma.notification.create({
          data: {
            userId: claim.claimantId,
            type: 'CLAIM_UPDATED',
            title: 'Item handover recorded',
            body: `Your item handover for claim ${claim.claimCode} has been completed and marked RETURNED.`,
            metadata: { claimId: claim.id, itemId: claim.itemId },
          },
        });
      }

      res.json({
        success: true,
        data: {
          id: updated.id,
          custodyCode: updated.custodyCode,
          status: updated.status,
          releasedAt: updated.releasedAt?.toISOString() ?? null,
        },
        message: 'Item handover recorded and status updated to RETURNED',
      });
    } catch (err) {
      next(err);
    }
  }
);
