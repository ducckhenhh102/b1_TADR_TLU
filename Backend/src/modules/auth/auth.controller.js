import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { extractAccessToken } from '../../middleware/authenticate.js';
import { presenceStore } from '../../lib/presence.js';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  heartbeatSchema,
} from './auth.schema.js';
import {
  registerUser,
  loginUser,
  refreshSession,
  logoutSession,
  getTokenMaxAgeMs,
} from './auth.service.js';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: env.COOKIE_SAMESITE,
  secure: env.NODE_ENV === 'production' || env.COOKIE_SAMESITE === 'none',
  path: '/',
};

function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie('access_token', accessToken, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: getTokenMaxAgeMs(accessToken, 15 * 60 * 1000),
  });
  res.cookie('refresh_token', refreshToken, {
    ...BASE_COOKIE_OPTIONS,
    maxAge: getTokenMaxAgeMs(refreshToken, 7 * 24 * 60 * 60 * 1000),
  });
}

function clearAuthCookies(res) {
  res.clearCookie('access_token', BASE_COOKIE_OPTIONS);
  res.clearCookie('refresh_token', BASE_COOKIE_OPTIONS);
}

export async function registerController(req, res, next) {
  try {
    const input = registerSchema.parse(req.body);
    const result = await registerUser(input);

    if (result.pendingApproval) {
      return res.status(201).json({
        user: result.user,
        pendingApproval: true,
      });
    }

    setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    return res.status(201).json({
      user: result.user,
      accessToken: result.accessToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function loginController(req, res, next) {
  try {
    const input = loginSchema.parse(req.body);
    const ipAddress = req.ip || req.socket?.remoteAddress || null;
    const userAgent = req.headers['user-agent'] || null;

    const result = await loginUser({
      ...input,
      ipAddress,
      userAgent,
    });

    setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    return res.status(200).json({
      user: result.user,
      accessToken: result.accessToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function refreshController(req, res, next) {
  try {
    const body = refreshSchema.parse(req.body);
    const refreshToken = req.cookies?.refresh_token || body?.refreshToken;
    const result = await refreshSession(refreshToken);

    setAuthCookies(res, {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });

    return res.status(200).json({
      user: result.user,
      accessToken: result.accessToken,
    });
  } catch (err) {
    return next(err);
  }
}

export async function logoutController(req, res, next) {
  try {
    const refreshToken = req.cookies?.refresh_token || req.body?.refreshToken || null;
    let userId = req.user?.id || null;

    if (!userId) {
      const accessToken = extractAccessToken(req);
      if (accessToken) {
        try {
          const payload = jwt.verify(accessToken, env.JWT_ACCESS_SECRET);
          if (payload?.sub) {
            userId = payload.sub;
          }
        } catch {
          // Ignore expired/invalid access token during logout
        }
      }
    }

    const result = await logoutSession({ refreshToken, userId });
    clearAuthCookies(res);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

export async function meController(req, res) {
  return res.status(200).json({ user: req.user });
}

export async function heartbeatController(req, res, next) {
  try {
    const input = heartbeatSchema.parse(req.body);
    presenceStore.touch(req.user, input.currentPath);
    const { onlineCount } = presenceStore.getSnapshot();
    return res.status(200).json({ ok: true, onlineCount });
  } catch (err) {
    return next(err);
  }
}
