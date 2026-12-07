import { Router } from 'express';
import { updateProfileSchema } from '@campus-find/validation';
import { recordAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/prisma.js';
import { authenticate, type AuthenticatedRequest } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { toAuthUserDTO } from '../auth/auth.service.js';

export const usersRouter = Router();

usersRouter.get('/me', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: { role: true },
    });

    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    res.json({ success: true, data: toAuthUserDTO(user) });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/me', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = updateProfileSchema.parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.auth!.userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.department !== undefined ? { department: input.department } : {}),
        ...(input.course !== undefined ? { course: input.course } : {}),
        ...(input.yearOfStudy !== undefined ? { yearOfStudy: input.yearOfStudy } : {}),
      },
      include: { role: true },
    });

    await recordAuditLog({
      actorId: req.auth!.userId,
      action: 'USER_PROFILE_UPDATED',
      entity: 'user',
      entityId: req.auth!.userId,
      ipAddress: req.ip ?? null,
    });

    res.json({ success: true, data: toAuthUserDTO(updated) });
  } catch (err) {
    next(err);
  }
});
