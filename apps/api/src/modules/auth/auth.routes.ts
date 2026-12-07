import { Router } from 'express';
import { z } from 'zod';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@campus-find/validation';
import { env } from '../../config/env.js';
import { authenticate, type AuthenticatedRequest } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { authRateLimiter } from '../../middleware/rateLimiter.js';
import * as authService from './auth.service.js';

export const authRouter = Router();

function getRequestContext(req: AuthenticatedRequest) {
  return {
    ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
    userAgent: req.headers['user-agent'] ?? null,
  };
}

function setAuthCookies(res: import('express').Response, accessToken: string, refreshToken: string) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie('cf_access_token', accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 15 * 60 * 1000,
    path: '/',
  });
  res.cookie('cf_refresh_token', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/v1/auth',
  });
}

authRouter.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const result = await authService.registerUser(input, getRequestContext(req));
    res.status(201).json({
      success: true,
      data: result,
      message: 'Registration successful. Please verify your college email.',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-email', authRateLimiter, async (req, res, next) => {
  try {
    const { email, otp } = verifyEmailSchema.parse(req.body);
    const result = await authService.verifyUserEmail(email, otp, getRequestContext(req));
    res.json({
      success: true,
      data: result,
      message: result.alreadyVerified ? 'Email already verified' : 'Email verified successfully',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/resend-verification', authRateLimiter, async (req, res, next) => {
  try {
    const { email } = resendVerificationSchema.parse(req.body);
    const result = await authService.resendVerificationOtp(email);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const result = await authService.loginUser(input, getRequestContext(req));
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const tokenFromBody = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : null;
    const tokenFromCookie = req.cookies?.cf_refresh_token as string | undefined;
    const rawToken = tokenFromBody || tokenFromCookie;

    if (!rawToken) {
      throw new AppError(401, 'REFRESH_TOKEN_MISSING', 'Refresh token is required');
    }

    const result = await authService.refreshSession(rawToken, getRequestContext(req));
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (req.auth) {
      await authService.logoutSession(req.auth.sessionId, req.auth.userId, getRequestContext(req));
    }
    res.clearCookie('cf_access_token', { path: '/' });
    res.clearCookie('cf_refresh_token', { path: '/api/v1/auth' });
    res.json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/forgot-password', authRateLimiter, async (req, res, next) => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const result = await authService.requestPasswordReset(email, getRequestContext(req));
    res.json({
      success: true,
      data: result,
      message: 'If an account matches this email, a reset code has been sent.',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/reset-password', authRateLimiter, async (req, res, next) => {
  try {
    const { email, token, newPassword } = resetPasswordSchema.parse(req.body);
    await authService.resetUserPassword(email, token, newPassword, getRequestContext(req));
    res.json({
      success: true,
      data: { reset: true },
      message: 'Password updated. Please log in with your new password.',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/setup', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await authService.setupMfa(req.auth!.userId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/verify', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { code } = z.object({ code: z.string().regex(/^\d{6}$/) }).parse(req.body);
    const result = await authService.verifyAndEnableMfa(
      req.auth!.userId,
      code,
      getRequestContext(req)
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});
