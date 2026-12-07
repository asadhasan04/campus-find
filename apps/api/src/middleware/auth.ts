import type { NextFunction, Request, Response } from 'express';
import { PRIVILEGED_ROLES, type RoleName } from '@campus-find/types';
import { verifyAccessToken } from '../lib/jwt.js';
import { prisma } from '../lib/prisma.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    email: string;
    role: RoleName;
    sessionId: string;
    mfaVerified: boolean;
  };
}

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookieToken = req.cookies?.cf_access_token as string | undefined;
    const token = bearerToken || cookieToken;

    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Session expired or invalid token');
    }

    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      include: {
        user: {
          include: { role: true },
        },
      },
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new AppError(401, 'SESSION_REVOKED', 'Session has expired or been revoked');
    }

    if (session.user.isRestricted) {
      throw new AppError(
        403,
        'ACCOUNT_RESTRICTED',
        'Your account is currently restricted. Please contact campus moderators.'
      );
    }

    req.auth = {
      userId: session.user.id,
      email: session.user.email,
      role: session.user.role.name as RoleName,
      sessionId: session.id,
      mfaVerified: payload.mfaVerified,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRoles(...allowedRoles: RoleName[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action')
      );
      return;
    }

    if (
      PRIVILEGED_ROLES.includes(req.auth.role) &&
      req.auth.role === 'SUPER_ADMIN' &&
      !req.auth.mfaVerified
    ) {
      // Super Admins must authenticate with MFA enabled/verified for sensitive admin endpoints
      // unless MFA is not yet enrolled (handled during login/setup flow).
      next(
        new AppError(
          403,
          'MFA_REQUIRED',
          'Multi-factor authentication verification is required for administrator actions'
        )
      );
      return;
    }

    next();
  };
}
