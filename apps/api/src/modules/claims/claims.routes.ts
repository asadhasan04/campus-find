import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { createClaimSchema, reviewClaimSchema } from '@campus-find/validation';
import {
  authenticate,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import * as claimsService from './claims.service.js';

export const claimsRouter = Router();

const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
  fileFilter(_req, file, cb) {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG, and WebP images are allowed'));
    }
  },
});

claimsRouter.post('/', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createClaimSchema.parse(req.body);
    const result = await claimsService.submitClaim(req.auth!.userId, req.auth!.role, input, {
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
    res.status(201).json({
      success: true,
      data: result,
      message: `Claim ${result.claimCode} submitted`,
    });
  } catch (err) {
    next(err);
  }
});

claimsRouter.get('/my', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const claims = await claimsService.listMyClaims(req.auth!.userId);
    res.json({ success: true, data: claims });
  } catch (err) {
    next(err);
  }
});

claimsRouter.get(
  '/',
  authenticate,
  requireRoles('STAFF', 'MODERATOR', 'SUPER_ADMIN'),
  async (req, res, next) => {
    try {
      const status = z
        .enum(['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'DISPUTED'])
        .optional()
        .parse(req.query.status);
      const claims = await claimsService.listClaimsForReview(status);
      res.json({ success: true, data: claims });
    } catch (err) {
      next(err);
    }
  }
);

claimsRouter.get('/:id', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = z.string().uuid('Invalid claim ID').parse(req.params.id);
    const claim = await claimsService.getClaimDetail(
      id,
      req.auth!.userId,
      req.auth!.role
    );
    res.json({ success: true, data: claim });
  } catch (err) {
    next(err);
  }
});

claimsRouter.post(
  '/:id/evidence',
  authenticate,
  evidenceUpload.array('images', 4),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = z.string().uuid('Invalid claim ID').parse(req.params.id);
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      const result = await claimsService.attachClaimEvidence({
        claimId: id,
        userId: req.auth!.userId,
        role: req.auth!.role,
        files,
        ipAddress: req.ip ?? null,
      });
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

claimsRouter.patch(
  '/:id',
  authenticate,
  requireRoles('STAFF', 'SUPER_ADMIN'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = z.string().uuid('Invalid claim ID').parse(req.params.id);
      const input = reviewClaimSchema.parse(req.body);
      const updated = await claimsService.reviewClaim(
        id,
        req.auth!.userId,
        req.auth!.role,
        input,
        { ipAddress: req.ip ?? null }
      );
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);
