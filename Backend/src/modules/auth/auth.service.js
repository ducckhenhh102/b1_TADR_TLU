import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { presenceStore } from '../../lib/presence.js';

const BCRYPT_ROUNDS = 10;

export function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    studentCode: user.studentCode ?? null,
    role: user.role,
    status: user.status,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
  };
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function signAccessToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES,
  });
}

function signRefreshToken(user) {
  return jwt.sign({ sub: user.id, jti: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES,
  });
}

export function getTokenMaxAgeMs(token, fallbackMs) {
  const decoded = jwt.decode(token);
  if (decoded && typeof decoded === 'object' && typeof decoded.exp === 'number') {
    const diff = decoded.exp * 1000 - Date.now();
    if (diff > 0) return diff;
  }
  return fallbackMs;
}

async function issueSessionTokens(user, db = prisma) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const decodedRefresh = jwt.decode(refreshToken);
  const expiresAt =
    decodedRefresh && typeof decodedRefresh === 'object' && typeof decodedRefresh.exp === 'number'
      ? new Date(decodedRefresh.exp * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    },
  });

  return { accessToken, refreshToken };
}

async function getSettingValue(key, defaultValue) {
  const setting = await prisma.setting.findUnique({ where: { key } });
  return setting ? setting.value : defaultValue;
}

export async function registerUser({ email, fullName, studentCode, password }) {
  const allowSelfRegistration = await getSettingValue('allow_self_registration', 'true');
  if (allowSelfRegistration === 'false') {
    throw new AppError('Self-registration is currently disabled', 403, 'REGISTRATION_DISABLED');
  }

  const existingByEmail = await prisma.user.findUnique({ where: { email } });
  if (existingByEmail) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  if (studentCode) {
    const existingByCode = await prisma.user.findUnique({ where: { studentCode } });
    if (existingByCode) {
      throw new AppError('An account with this student code already exists', 409, 'STUDENT_CODE_EXISTS');
    }
  }

  const requireApproval = (await getSettingValue('require_user_approval', 'false')) === 'true';
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      email,
      fullName,
      studentCode: studentCode ?? null,
      passwordHash,
      role: 'USER',
      status: requireApproval ? 'PENDING' : 'ACTIVE',
    },
  });

  const safeUser = sanitizeUser(user);

  if (requireApproval) {
    return { user: safeUser, pendingApproval: true };
  }

  const { accessToken, refreshToken } = await issueSessionTokens(user);
  return { user: safeUser, accessToken, refreshToken, pendingApproval: false };
}

export async function loginUser({ identifier, password, ipAddress, userAgent }) {
  const trimmed = identifier.trim();
  const normalizedEmail = trimmed.toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedEmail }, { studentCode: trimmed }],
    },
  });

  if (!user) {
    throw new AppError('Invalid email/student code or password', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email/student code or password', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'ACTIVE') {
    await prisma.loginLog.create({
      data: {
        userId: user.id,
        identifier: trimmed,
        ipAddress: ipAddress || null,
        userAgent: userAgent || null,
        status: 'BLOCKED',
      },
    });
    throw new AppError(
      user.status === 'PENDING'
        ? 'Your account is pending administrator approval'
        : 'Your account has been suspended',
      403,
      'ACCOUNT_BLOCKED'
    );
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  await prisma.loginLog.create({
    data: {
      userId: updatedUser.id,
      identifier: trimmed,
      ipAddress: ipAddress || null,
      userAgent: userAgent || null,
      status: 'SUCCESS',
    },
  });

  const { accessToken, refreshToken } = await issueSessionTokens(updatedUser);
  const safeUser = sanitizeUser(updatedUser);

  presenceStore.touch(safeUser, '/dashboard');

  return { user: safeUser, accessToken, refreshToken };
}

export async function refreshSession(refreshToken) {
  if (!refreshToken) {
    throw new AppError('Refresh token is required', 401, 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
  } catch {
    throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHORIZED');
  }

  if (!payload?.sub) {
    throw new AppError('Invalid refresh token payload', 401, 'UNAUTHORIZED');
  }

  const tokenHash = hashToken(refreshToken);
  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (
    !storedToken ||
    storedToken.revokedAt !== null ||
    storedToken.expiresAt <= new Date() ||
    !storedToken.user
  ) {
    throw new AppError('Refresh token has been revoked or expired', 401, 'UNAUTHORIZED');
  }

  if (storedToken.user.status !== 'ACTIVE') {
    throw new AppError('Account is not active', 403, 'ACCOUNT_INACTIVE');
  }

  const { accessToken, refreshToken: newRefreshToken } = await prisma.$transaction(async (tx) => {
    const { count } = await tx.refreshToken.updateMany({
      where: {
        id: storedToken.id,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    if (count !== 1) {
      throw new AppError('Refresh token has been revoked or expired', 401, 'UNAUTHORIZED');
    }

    return issueSessionTokens(storedToken.user, tx);
  });

  return {
    user: sanitizeUser(storedToken.user),
    accessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutSession({ refreshToken, userId }) {
  let resolvedUserId = userId || null;

  if (refreshToken) {
    const tokenHash = hashToken(refreshToken);
    const existing = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, revokedAt: true },
    });
    if (existing) {
      if (!existing.revokedAt) {
        await prisma.refreshToken.update({
          where: { id: existing.id },
          data: { revokedAt: new Date() },
        });
      }
      if (!resolvedUserId) {
        resolvedUserId = existing.userId;
      }
    }
  }

  if (resolvedUserId) {
    presenceStore.remove(resolvedUserId);
  }

  return { ok: true };
}
