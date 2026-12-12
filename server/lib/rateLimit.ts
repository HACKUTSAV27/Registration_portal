import type { NextFunction, Request, Response } from 'express';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  resetAtUnixSec: number;
}

/**
 * Bounded sliding-window per-key rate limiter.
 * Supports both manual failure counting (logins) and request middleware (global burst protection).
 */
export function createSlidingRateLimiter(
  maxAttempts: number,
  windowMs: number,
  maxKeys = 10_000
) {
  const buckets = new Map<string, number[]>();

  function getClientKey(req: Request, keySuffix?: string): string {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    return keySuffix ? `${ip}:${keySuffix}` : ip;
  }

  function pruneExpired(now: number): void {
    for (const [k, list] of buckets.entries()) {
      const fresh = list.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, fresh);
    }
    while (buckets.size > maxKeys) {
      const oldest = buckets.keys().next().value;
      if (oldest === undefined) break;
      buckets.delete(oldest);
    }
  }

  function evictIfNeeded(now: number): void {
    if (buckets.size >= maxKeys) {
      pruneExpired(now);
    }
  }

  function evaluate(key: string, consumeNow: boolean): RateLimitResult {
    const now = Date.now();
    const fresh = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
    if (fresh.length >= maxAttempts) {
      const oldest = fresh[0];
      const resetMs = Math.max(1000, windowMs - (now - oldest));
      buckets.set(key, fresh);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.ceil(resetMs / 1000),
        resetAtUnixSec: Math.ceil((now + resetMs) / 1000),
      };
    }

    if (consumeNow) {
      evictIfNeeded(now);
      fresh.push(now);
      buckets.set(key, fresh);
    } else if (fresh.length === 0) {
      buckets.delete(key);
    } else {
      buckets.set(key, fresh);
    }

    const oldest = fresh[0] ?? now;
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - fresh.length),
      retryAfterSec: 0,
      resetAtUnixSec: Math.ceil((oldest + windowMs) / 1000),
    };
  }

  return {
    check(req: Request, keySuffix?: string): RateLimitResult {
      return evaluate(getClientKey(req, keySuffix), false);
    },
    consume(req: Request, keySuffix?: string): RateLimitResult {
      return evaluate(getClientKey(req, keySuffix), true);
    },
    recordFailure(req: Request, keySuffix?: string): void {
      const key = getClientKey(req, keySuffix);
      const now = Date.now();
      evictIfNeeded(now);
      const recent = (buckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
      recent.push(now);
      buckets.set(key, recent);
    },
    reset(req: Request, keySuffix?: string): void {
      buckets.delete(getClientKey(req, keySuffix));
    },
    middleware(label = 'Too many requests. Please try again shortly.') {
      return (req: Request, res: Response, next: NextFunction): void => {
        const result = evaluate(getClientKey(req), true);
        res.setHeader('X-RateLimit-Limit', String(maxAttempts));
        res.setHeader('X-RateLimit-Remaining', String(result.remaining));
        res.setHeader('X-RateLimit-Reset', String(result.resetAtUnixSec));
        if (!result.allowed) {
          res.setHeader('Retry-After', String(result.retryAfterSec));
          res.status(429).json({
            error: `${label} Retry in ${result.retryAfterSec}s.`,
          });
          return;
        }
        next();
      };
    },
  };
}
