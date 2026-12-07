import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';

export const taxonomyRouter = Router();

taxonomyRouter.get('/categories', async (_req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        isHighValue: true,
      },
    });
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

taxonomyRouter.get('/locations', async (_req, res, next) => {
  try {
    const locations = await prisma.location.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        building: true,
        zone: true,
      },
    });
    res.json({ success: true, data: locations });
  } catch (err) {
    next(err);
  }
});
