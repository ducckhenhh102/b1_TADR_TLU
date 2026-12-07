import { env } from '../config/env.js';

/**
 * Lightweight in-memory sliding-window rate limiter.
 * Disabled in `test` mode so automated Vitest suites remain deterministic.
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 15,
  keyGenerator = (req) => req.ip || 'unknown',
  message = 'Quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.',
} = {}) {
  const hits = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }, Math.max(windowMs, 60_000));
  cleanupTimer.unref?.();

  return function rateLimitMiddleware(req, res, next) {
    if (env.NODE_ENV === 'test') {
      return next();
    }

    const now = Date.now();
    const key = String(keyGenerator(req) || 'unknown');
    let entry = hits.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    if (entry.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message,
          retryAfterSec,
        },
      });
    }

    return next();
  };
}

/**
 * Prevents browsers, proxies, and search engines from caching or indexing Admin responses.
 */
export function adminSecurityHeaders(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return next();
}

/**
 * Optional IP allowlist for Admin APIs (configured via ADMIN_IP_ALLOWLIST="1.2.3.4,5.6.7.8").
 * Non-listed IPs receive 404 Not Found so the Admin API surface stays hidden.
 */
export function adminIpAllowlist(req, res, next) {
  if (env.NODE_ENV === 'test' || !env.ADMIN_IP_ALLOWLIST) {
    return next();
  }

  const allowed = env.ADMIN_IP_ALLOWLIST.split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);

  if (allowed.length === 0) {
    return next();
  }

  const clientIp = (req.ip || '').replace(/^::ffff:/, '');
  if (!allowed.includes(clientIp)) {
    return res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  }

  return next();
}
