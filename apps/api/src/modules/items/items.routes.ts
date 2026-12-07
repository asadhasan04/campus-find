import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  createFoundItemSchema,
  createLostItemSchema,
  itemSearchQuerySchema,
} from '@campus-find/validation';
import { authenticate, type AuthenticatedRequest } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import * as itemsService from './items.service.js';

export const itemsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per image
    files: 5,
  },
  fileFilter(_req, file, cb) {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG, and WebP images are allowed'));
    }
  },
});

itemsRouter.get('/', async (req, res, next) => {
  try {
    const query = itemSearchQuerySchema.parse(req.query);
    const result = await itemsService.searchItems(query);
    res.json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  } catch (err) {
    next(err);
  }
});

itemsRouter.get('/my', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Math.min(50, Number(req.query.limit || 20));
    const result = await itemsService.getMyItems(req.auth!.userId, page, limit);
    res.json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  } catch (err) {
    next(err);
  }
});

itemsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid('Invalid item ID').parse(req.params.id);
    const item = await itemsService.getPublicItemById(id);
    res.json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
});

itemsRouter.get('/:id/matches', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = z.string().uuid('Invalid item ID').parse(req.params.id);
    const matches = await itemsService.getMatchesForItem(
      id,
      req.auth!.userId,
      req.auth!.role
    );
    res.json({ success: true, data: matches });
  } catch (err) {
    next(err);
  }
});

itemsRouter.post('/lost', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createLostItemSchema.parse(req.body);
    const item = await itemsService.createLostItem(req.auth!.userId, req.auth!.role, input, {
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
    res.status(201).json({
      success: true,
      data: item,
      message: `Lost item report ${item.reportCode} created`,
    });
  } catch (err) {
    next(err);
  }
});

itemsRouter.post('/found', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = createFoundItemSchema.parse(req.body);
    const item = await itemsService.createFoundItem(req.auth!.userId, req.auth!.role, input, {
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
    res.status(201).json({
      success: true,
      data: item,
      message: `Found item report ${item.reportCode} created`,
    });
  } catch (err) {
    next(err);
  }
});

itemsRouter.post(
  '/:id/images',
  authenticate,
  upload.array('images', 5),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const itemId = z.string().uuid('Invalid item ID').parse(req.params.id);
      const visibility =
        req.body?.visibility === 'PRIVATE_EVIDENCE' ? 'PRIVATE_EVIDENCE' : 'PUBLIC';
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];

      const uploaded = await itemsService.addItemImages({
        itemId,
        userId: req.auth!.userId,
        role: req.auth!.role,
        files,
        visibility,
        ipAddress: req.ip ?? null,
      });

      res.status(201).json({ success: true, data: uploaded });
    } catch (err) {
      next(err);
    }
  }
);

itemsRouter.delete('/:id', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const itemId = z.string().uuid('Invalid item ID').parse(req.params.id);
    const result = await itemsService.archiveItem(itemId, req.auth!.userId, req.auth!.role, {
      ipAddress: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});
