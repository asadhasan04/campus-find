import type { AuthUserDTO, RoleName } from '@campus-find/types';
import { isAllowedCollegeEmail, normalizeEmail } from '@campus-find/shared';
import type { LoginInput, RegisterInput } from '@campus-find/validation';
import { env } from '../../config/env.js';
import { recordAuditLog } from '../../lib/audit.js';
import {
  buildTotpUri,
  decryptSensitiveText,
  encryptSensitiveText,
  generateNumericOtp,
  generateTotpSecret,
  hashPassword,
  sha256,
  verifyPassword,
  verifyTotpCode,
} from '../../lib/crypto.js';
import { sendTransactionalEmail } from '../../lib/email.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../lib/jwt.js';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../middleware/errorHandler.js';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const VERIFICATION_TTL_MS = 5 * 60 * 1000; // 5-minute OTP expiry
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60-second resend cooldown
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface RequestContext {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export function toAuthUserDTO(user: {
  id: string;
  fullName: string;
  email: string;
  department: string;
  course: string | null;
  yearOfStudy: string | null;
  designation: 'STUDENT' | 'FACULTY' | 'STAFF';
  emailVerified: boolean;
  mfaEnabled: boolean;
  isRestricted: boolean;
  createdAt: Date;
  role: { name: string };
}): AuthUserDTO {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    department: user.department,
    course: user.course,
    yearOfStudy: user.yearOfStudy,
    designation: user.designation,
    role: user.role.name as RoleName,
    emailVerified: user.emailVerified,
    mfaEnabled: user.mfaEnabled,
    isRestricted: user.isRestricted,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function registerUser(input: RegisterInput, ctx: RequestContext) {
  const normalizedEmail = normalizeEmail(input.email);

  if (!isAllowedCollegeEmail(normalizedEmail, env.allowedEmailDomains)) {
    throw new AppError(
      400,
      'DISALLOWED_EMAIL_DOMAIN',
      `Only approved college email domains (${env.allowedEmailDomains.map((d) => `@${d}`).join(', ')}) are permitted for registration`
    );
  }

  if (input.designation === 'STAFF') {
    throw new AppError(
      403,
      'STAFF_PROVISIONING_REQUIRED',
      'Lost & Found staff accounts must be provisioned or promoted by College Administration'
    );
  }

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this college email already exists');
  }

  const assignedRoleName: RoleName = input.designation === 'FACULTY' ? 'FACULTY' : 'STUDENT';
  const role = await prisma.role.findUnique({ where: { name: assignedRoleName } });
  if (!role) {
    throw new AppError(500, 'ROLE_NOT_SEEDED', 'System roles have not been initialized');
  }

  const passwordHash = await hashPassword(input.password);
  const otp = generateNumericOtp(6);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        fullName: input.fullName,
        email: normalizedEmail,
        passwordHash,
        department: input.department,
        course: input.course ?? null,
        yearOfStudy: input.yearOfStudy ?? null,
        designation: input.designation,
        roleId: role.id,
        acceptedPolicyAt: new Date(),
      },
      include: { role: true },
    });

    await tx.verificationToken.create({
      data: {
        userId: created.id,
        purpose: 'EMAIL_VERIFICATION',
        tokenHash: sha256(otp),
        expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
      },
    });

    return created;
  });

  const emailResult = await sendTransactionalEmail({
    to: user.email,
    purpose: 'EMAIL_VERIFICATION_OTP',
    subject: 'CAMPUS FIND — Verify your college email',
    text: `Your CAMPUS FIND verification code is ${otp}. It expires in 5 minutes.`,
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'AUTH_REGISTER',
    entity: 'user',
    entityId: user.id,
    metadata: {
      designation: user.designation,
      department: user.department,
      emailDeliveryStatus: emailResult.status,
    },
    ...ctx,
  });

  return {
    user: toAuthUserDTO(user),
    verificationRequired: true,
    emailDeliveryStatus: emailResult.status,
    ...(emailResult.errorMessage ? { emailDeliveryNote: emailResult.errorMessage } : {}),
  };
}

export async function verifyUserEmail(email: string, otp: string, ctx: RequestContext) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { role: true },
  });

  if (!user) {
    throw new AppError(400, 'INVALID_VERIFICATION', 'Invalid email or verification code');
  }

  if (user.emailVerified) {
    return { user: toAuthUserDTO(user), alreadyVerified: true };
  }

  const token = await prisma.verificationToken.findFirst({
    where: {
      userId: user.id,
      purpose: 'EMAIL_VERIFICATION',
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!token) {
    throw new AppError(400, 'INVALID_VERIFICATION', 'Invalid or expired verification code');
  }

  if (token.attemptCount >= OTP_MAX_ATTEMPTS) {
    await prisma.verificationToken.update({
      where: { id: token.id },
      data: { usedAt: new Date() },
    });
    throw new AppError(
      429,
      'OTP_MAX_ATTEMPTS_EXCEEDED',
      'Maximum verification attempts exceeded. Request a new 6-digit code.'
    );
  }

  if (token.tokenHash !== sha256(otp)) {
    const nextAttempts = token.attemptCount + 1;
    await prisma.verificationToken.update({
      where: { id: token.id },
      data: {
        attemptCount: nextAttempts,
        ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { usedAt: new Date() } : {}),
      },
    });
    await recordAuditLog({
      actorId: user.id,
      action: 'AUTH_EMAIL_OTP_FAILED',
      entity: 'user',
      entityId: user.id,
      metadata: { attemptCount: nextAttempts },
      ...ctx,
    });
    throw new AppError(
      400,
      'INVALID_VERIFICATION',
      nextAttempts >= OTP_MAX_ATTEMPTS
        ? 'Maximum verification attempts exceeded. Request a new 6-digit code.'
        : 'Invalid or expired verification code'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.verificationToken.update({
      where: { id: token.id },
      data: { usedAt: new Date() },
    });

    return tx.user.update({
      where: { id: user.id },
      data: { emailVerified: true, emailVerifiedAt: new Date() },
      include: { role: true },
    });
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'AUTH_EMAIL_VERIFIED',
    entity: 'user',
    entityId: user.id,
    ...ctx,
  });

  return { user: toAuthUserDTO(updated), alreadyVerified: false };
}

export async function resendVerificationOtp(email: string) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user || user.emailVerified) {
    return { sent: true, emailDeliveryStatus: 'NOT_APPLICABLE' as const };
  }

  const latestToken = await prisma.verificationToken.findFirst({
    where: {
      userId: user.id,
      purpose: 'EMAIL_VERIFICATION',
    },
    orderBy: { createdAt: 'desc' },
  });

  if (
    latestToken &&
    Date.now() - latestToken.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    throw new AppError(
      429,
      'OTP_RESEND_COOLDOWN',
      'Please wait 60 seconds before requesting a new verification code'
    );
  }

  const otp = generateNumericOtp(6);
  await prisma.$transaction([
    prisma.verificationToken.updateMany({
      where: { userId: user.id, purpose: 'EMAIL_VERIFICATION', usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.verificationToken.create({
      data: {
        userId: user.id,
        purpose: 'EMAIL_VERIFICATION',
        tokenHash: sha256(otp),
        expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
      },
    }),
  ]);

  const emailResult = await sendTransactionalEmail({
    to: user.email,
    purpose: 'EMAIL_VERIFICATION_RESEND',
    subject: 'CAMPUS FIND — New email verification code',
    text: `Your new CAMPUS FIND verification code is ${otp}. It expires in 5 minutes.`,
  });

  if (emailResult.status === 'FAILED') {
    throw new AppError(
      502,
      'EMAIL_PROVIDER_FAILED',
      emailResult.errorMessage || 'Email provider failed to accept verification message'
    );
  }

  return {
    sent: emailResult.status === 'PROVIDER_ACCEPTED',
    emailDeliveryStatus: emailResult.status,
    ...(emailResult.errorMessage ? { emailDeliveryNote: emailResult.errorMessage } : {}),
  };
}

export async function loginUser(input: LoginInput, ctx: RequestContext) {
  const normalizedEmail = normalizeEmail(input.email);
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: { role: true },
  });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await recordAuditLog({
      actorId: user.id,
      action: 'AUTH_LOGIN_BLOCKED_LOCKOUT',
      entity: 'user',
      entityId: user.id,
      ...ctx,
    });
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      'Account temporarily locked due to multiple failed login attempts. Try again later.'
    );
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) {
    const attempts = user.failedLoginAttempts + 1;
    const shouldLock = attempts >= MAX_FAILED_LOGIN_ATTEMPTS;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: shouldLock ? 0 : attempts,
        lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
      entity: 'user',
      entityId: user.id,
      metadata: { attempts },
      ...ctx,
    });

    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.emailVerified) {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Please verify your college email before logging in'
    );
  }

  if (user.isRestricted) {
    throw new AppError(
      403,
      'ACCOUNT_RESTRICTED',
      'Your account is currently restricted by campus moderators'
    );
  }

  let mfaVerified = false;
  if (user.mfaEnabled) {
    if (!input.mfaCode) {
      throw new AppError(401, 'MFA_CODE_REQUIRED', 'Enter your 6-digit authenticator code');
    }
    if (!user.mfaSecretEncrypted) {
      throw new AppError(500, 'MFA_MISCONFIGURED', 'MFA secret missing');
    }
    const secret = decryptSensitiveText(user.mfaSecretEncrypted);
    if (!verifyTotpCode(secret, input.mfaCode)) {
      await recordAuditLog({
        actorId: user.id,
        action: 'AUTH_MFA_FAILED',
        entity: 'user',
        entityId: user.id,
        ...ctx,
      });
      throw new AppError(401, 'INVALID_MFA_CODE', 'Invalid authenticator code');
    }
    mfaVerified = true;
  }

  const sessionPlaceholderHash = sha256(`${user.id}:${Date.now()}:${Math.random()}`);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  const session = await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: sessionPlaceholderHash,
      userAgent: ctx.userAgent?.slice(0, 500) ?? null,
      ipAddress: ctx.ipAddress ?? null,
      expiresAt,
    },
  });

  const refreshToken = signRefreshToken({ sub: user.id, sessionId: session.id });
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role.name as RoleName,
    sessionId: session.id,
    mfaVerified,
  });

  await prisma.$transaction([
    prisma.session.update({
      where: { id: session.id },
      data: { refreshTokenHash: sha256(refreshToken) },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    }),
  ]);

  await recordAuditLog({
    actorId: user.id,
    action: 'AUTH_LOGIN_SUCCESS',
    entity: 'session',
    entityId: session.id,
    ...ctx,
  });

  return {
    user: toAuthUserDTO(user),
    accessToken,
    refreshToken,
    mfaSetupRecommended:
      (user.role.name === 'SUPER_ADMIN' ||
        user.role.name === 'MODERATOR' ||
        user.role.name === 'STAFF') &&
      !user.mfaEnabled,
  };
}

export async function refreshSession(rawRefreshToken: string, ctx: RequestContext) {
  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token');
  }

  const session = await prisma.session.findUnique({
    where: { id: decoded.sessionId },
    include: { user: { include: { role: true } } },
  });

  if (!session || session.userId !== decoded.sub) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Session not found');
  }

  // Token reuse or revoked session detection
  if (session.revokedAt || session.refreshTokenHash !== sha256(rawRefreshToken)) {
    await prisma.session.updateMany({
      where: { userId: session.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await recordAuditLog({
      actorId: session.userId,
      action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
      entity: 'session',
      entityId: session.id,
      ...ctx,
    });
    throw new AppError(401, 'SESSION_COMPROMISED', 'Session invalidated for security');
  }

  if (session.expiresAt < new Date()) {
    throw new AppError(401, 'SESSION_EXPIRED', 'Session expired. Please log in again.');
  }

  const newRefreshToken = signRefreshToken({
    sub: session.userId,
    sessionId: session.id,
  });
  const newAccessToken = signAccessToken({
    sub: session.userId,
    email: session.user.email,
    role: session.user.role.name as RoleName,
    sessionId: session.id,
    mfaVerified: session.user.mfaEnabled,
  });

  await prisma.session.update({
    where: { id: session.id },
    data: {
      refreshTokenHash: sha256(newRefreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    user: toAuthUserDTO(session.user),
  };
}

export async function logoutSession(sessionId: string, userId: string, ctx: RequestContext) {
  await prisma.session.updateMany({
    where: { id: sessionId, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  await recordAuditLog({
    actorId: userId,
    action: 'AUTH_LOGOUT',
    entity: 'session',
    entityId: sessionId,
    ...ctx,
  });
}

export async function requestPasswordReset(email: string, ctx: RequestContext) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    return { sent: true, emailDeliveryStatus: 'NOT_APPLICABLE' as const };
  }

  const latestReset = await prisma.verificationToken.findFirst({
    where: { userId: user.id, purpose: 'PASSWORD_RESET' },
    orderBy: { createdAt: 'desc' },
  });
  if (
    latestReset &&
    Date.now() - latestReset.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
  ) {
    throw new AppError(
      429,
      'OTP_RESEND_COOLDOWN',
      'Please wait 60 seconds before requesting another password reset code'
    );
  }

  const resetCode = generateNumericOtp(6);
  await prisma.$transaction([
    prisma.verificationToken.updateMany({
      where: { userId: user.id, purpose: 'PASSWORD_RESET', usedAt: null },
      data: { usedAt: new Date() },
    }),
    prisma.verificationToken.create({
      data: {
        userId: user.id,
        purpose: 'PASSWORD_RESET',
        tokenHash: sha256(resetCode),
        expiresAt: new Date(Date.now() + VERIFICATION_TTL_MS),
      },
    }),
  ]);

  const emailResult = await sendTransactionalEmail({
    to: user.email,
    purpose: 'PASSWORD_RESET_OTP',
    subject: 'CAMPUS FIND — Password Reset Code',
    text: `Your password reset code is ${resetCode}. It expires in 5 minutes.`,
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'AUTH_PASSWORD_RESET_REQUESTED',
    entity: 'user',
    entityId: user.id,
    metadata: { emailDeliveryStatus: emailResult.status },
    ...ctx,
  });

  return {
    sent: emailResult.status === 'PROVIDER_ACCEPTED',
    emailDeliveryStatus: emailResult.status,
    ...(emailResult.errorMessage ? { emailDeliveryNote: emailResult.errorMessage } : {}),
  };
}

export async function resetUserPassword(
  email: string,
  token: string,
  newPassword: string,
  ctx: RequestContext
) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired reset code');
  }

  const record = await prisma.verificationToken.findFirst({
    where: {
      userId: user.id,
      purpose: 'PASSWORD_RESET',
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired reset code');
  }

  if (record.attemptCount >= OTP_MAX_ATTEMPTS) {
    await prisma.verificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    throw new AppError(429, 'OTP_MAX_ATTEMPTS_EXCEEDED', 'Maximum reset attempts exceeded. Request a new code.');
  }

  if (record.tokenHash !== sha256(token)) {
    const nextAttempts = record.attemptCount + 1;
    await prisma.verificationToken.update({
      where: { id: record.id },
      data: {
        attemptCount: nextAttempts,
        ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { usedAt: new Date() } : {}),
      },
    });
    throw new AppError(400, 'INVALID_RESET_TOKEN', 'Invalid or expired reset code');
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.verificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
    }),
    prisma.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await recordAuditLog({
    actorId: user.id,
    action: 'AUTH_PASSWORD_RESET_COMPLETED',
    entity: 'user',
    entityId: user.id,
    ...ctx,
  });
}

export async function setupMfa(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: user.id },
    data: { mfaSecretEncrypted: encryptSensitiveText(secret) },
  });

  return {
    secret,
    otpauthUri: buildTotpUri(user.email, secret),
  };
}

export async function verifyAndEnableMfa(
  userId: string,
  code: string,
  ctx: RequestContext
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.mfaSecretEncrypted) {
    throw new AppError(400, 'MFA_NOT_INITIALIZED', 'Run MFA setup first');
  }

  const secret = decryptSensitiveText(user.mfaSecretEncrypted);
  if (!verifyTotpCode(secret, code)) {
    throw new AppError(400, 'INVALID_MFA_CODE', 'Verification code did not match');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { mfaEnabled: true },
  });

  await recordAuditLog({
    actorId: user.id,
    action: 'AUTH_MFA_ENABLED',
    entity: 'user',
    entityId: user.id,
    ...ctx,
  });

  return { mfaEnabled: true };
}
