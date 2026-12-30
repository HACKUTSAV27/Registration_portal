import crypto from 'node:crypto';
import zlib from 'node:zlib';
import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { createSlidingRateLimiter, type RateLimitResult } from '../lib/rateLimit.js';

export const corsMiddleware = cors({
  origin: env.corsOrigins.length > 0 ? env.corsOrigins : false,
  credentials: true,
});

// Global API burst limiter: 240 requests / min / IP (protects against floods while allowing normal dashboard + asset traffic)
export const globalApiLimiter = createSlidingRateLimiter(240, 60 * 1000, 20_000);
export const gatewayLoginLimiter = createSlidingRateLimiter(10, 15 * 60 * 1000);
export const signupLimiter = createSlidingRateLimiter(15, 15 * 60 * 1000);
export const signupBurstLimiter = createSlidingRateLimiter(4, 15 * 1000);
export const adminLoginLimiter = createSlidingRateLimiter(5, 15 * 60 * 1000);
export const volunteerLoginLimiter = createSlidingRateLimiter(8, 15 * 60 * 1000);
export const participantLoginLimiter = createSlidingRateLimiter(10, 15 * 60 * 1000);
export const registerLimiter = createSlidingRateLimiter(15, 15 * 60 * 1000);
export const passwordChangeLimiter = createSlidingRateLimiter(5, 15 * 60 * 1000);
export const paymentSubmitLimiter = createSlidingRateLimiter(5, 60 * 60 * 1000);
export const razorpayOrderLimiter = createSlidingRateLimiter(12, 15 * 60 * 1000);
export const supportLimiter = createSlidingRateLimiter(6, 15 * 60 * 1000);
export const teamCreateLimiter = createSlidingRateLimiter(3, 60 * 60 * 1000);
export const teamJoinLimiter = createSlidingRateLimiter(8, 15 * 60 * 1000);
export const teamActionLimiter = createSlidingRateLimiter(25, 15 * 60 * 1000);
export const profileUpdateLimiter = createSlidingRateLimiter(20, 15 * 60 * 1000);
export const uploadLimiter = createSlidingRateLimiter(20, 15 * 60 * 1000);
export const checkinLimiter = createSlidingRateLimiter(120, 60 * 1000);

type LimiterInstance = ReturnType<typeof createSlidingRateLimiter>;

export function consumeLimiter(
  limiter: LimiterInstance,
  req: Request,
  res: Response,
  options: { suffix?: string; message?: string; limit?: number } = {}
): boolean {
  const result: RateLimitResult = limiter.consume(req, options.suffix);
  if (options.limit !== undefined) {
    res.setHeader('X-RateLimit-Limit', String(options.limit));
  }
  res.setHeader('X-RateLimit-Remaining', String(result.remaining));
  res.setHeader('X-RateLimit-Reset', String(result.resetAtUnixSec));
  if (!result.allowed) {
    res.setHeader('Retry-After', String(result.retryAfterSec));
    const msg = options.message || 'Too many requests.';
    res.status(429).json({
      error: `${msg} Retry in ${result.retryAfterSec}s.`,
    });
    return false;
  }
  return true;
}

export function securityHeadersAndCsrfMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const reqId = (req.headers['x-request-id'] as string | undefined)?.slice(0, 64) || crypto.randomUUID();
  res.setHeader('X-Request-Id', reqId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (env.isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' https://accounts.google.com/gsi/client https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://lh3.googleusercontent.com https://images.shiksha.com https://cdn.razorpay.com",
      "connect-src 'self' https://accounts.google.com https://api.razorpay.com https://lumberjack.razorpay.com",
      "frame-src https://accounts.google.com https://www.google.com https://api.razorpay.com https://checkout.razorpay.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );

  // Same-origin CSRF guard on all mutating HTTP verbs
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    const originHeader = req.headers.origin;
    if (originHeader) {
      const host = req.headers.host || '';
      const sameHost =
        originHeader === `http://${host}` || originHeader === `https://${host}`;
      const explicitlyAllowed = env.corsOrigins.includes(originHeader);
      const devProxyOrigin =
        !env.isProduction &&
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]):(3001|417\d|517\d)$/.test(originHeader);
      if (!sameHost && !explicitlyAllowed && !devProxyOrigin) {
        res.status(403).json({ error: 'Forbidden: cross-site request origin rejected.' });
        return;
      }
    }
  }

  next();
}

/**
 * Lightweight built-in gzip compression for JSON/text responses >= 1 KB.
 * Skips SSE streams and already-compressed binary payloads.
 */
export function responseCompressionMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (!acceptEncoding.includes('gzip') || req.path.endsWith('/events')) {
    next();
    return;
  }

  const origJson = res.json.bind(res);
  res.json = (body: unknown): Response => {
    try {
      const jsonStr = JSON.stringify(body);
      if (jsonStr.length < 1024 || res.headersSent) {
        return origJson(body);
      }
      const compressed = zlib.gzipSync(Buffer.from(jsonStr, 'utf8'));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      return res.send(compressed);
    } catch {
      return origJson(body);
    }
  };
  next();
}
