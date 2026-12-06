import jwt from 'jsonwebtoken';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export function extractAccessToken(req) {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  if (req.cookies?.access_token) {
    return req.cookies.access_token;
  }
  return null;
}

export async function authenticate(req, _res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    } catch {
      return next(new AppError('Invalid or expired access token', 401, 'UNAUTHORIZED'));
    }

    if (!payload?.sub) {
      return next(new AppError('Invalid token payload', 401, 'UNAUTHORIZED'));
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        studentCode: true,
        role: true,
        status: true,
      },
    });

    if (!user) {
      return next(new AppError('User account not found', 401, 'UNAUTHORIZED'));
    }

    if (user.status !== 'ACTIVE') {
      return next(
        new AppError(
          user.status === 'PENDING'
            ? 'Account is pending administrator approval'
            : 'Account has been suspended',
          403,
          'ACCOUNT_INACTIVE'
        )
      );
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}
