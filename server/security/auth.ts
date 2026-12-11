import crypto from 'node:crypto';
import type express from 'express';

const ARGON_MEMORY_KIB = 65536;
const ARGON_PASSES = 3;
const ARGON_PARALLELISM = 1;
const ARGON_TAG_LEN = 32;

type Argon2SyncFn = (
  algorithm: 'argon2id' | 'argon2i' | 'argon2d',
  options: {
    message: string;
    nonce: Buffer;
    parallelism: number;
    tagLength: number;
    memory: number;
    passes: number;
  }
) => Buffer;

const argon2Sync = (crypto as unknown as { argon2Sync: Argon2SyncFn }).argon2Sync;

/**
 * Hashes a plaintext password using Node 24 native Argon2id with a 16-byte random salt.
 * Stored format: argon2id$m=65536,t=3,p=1$<saltHex>$<tagHex>
 */
export function hashPasswordArgon2id(password: string): string {
  const nonce = crypto.randomBytes(16);
  const tag = argon2Sync('argon2id', {
    message: password,
    nonce,
    parallelism: ARGON_PARALLELISM,
    tagLength: ARGON_TAG_LEN,
    memory: ARGON_MEMORY_KIB,
    passes: ARGON_PASSES,
  });
  return `argon2id$m=${ARGON_MEMORY_KIB},t=${ARGON_PASSES},p=${ARGON_PARALLELISM}$${nonce.toString(
    'hex'
  )}$${tag.toString('hex')}`;
}

/**
 * Constant-time Argon2id password verification.
 */
export function verifyPasswordArgon2id(password: string, encoded: string): boolean {
  try {
    const parts = encoded.split('$');
    if (parts.length !== 4 || parts[0] !== 'argon2id') return false;

    const paramPairs = Object.fromEntries(
      parts[1].split(',').map((kv) => {
        const [k, v] = kv.split('=');
        return [k, Number(v)];
      })
    );
    const nonce = Buffer.from(parts[2], 'hex');
    const expectedTag = Buffer.from(parts[3], 'hex');
    if (!nonce.length || !expectedTag.length) return false;

    const computed = argon2Sync('argon2id', {
      message: password,
      nonce,
      parallelism: paramPairs.p || ARGON_PARALLELISM,
      tagLength: expectedTag.length,
      memory: paramPairs.m || ARGON_MEMORY_KIB,
      passes: paramPairs.t || ARGON_PASSES,
    });

    return computed.length === expectedTag.length && crypto.timingSafeEqual(computed, expectedTag);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function parseCookies(req: express.Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const segment of header.split(';')) {
    const idx = segment.indexOf('=');
    if (idx === -1) continue;
    const key = segment.slice(0, idx).trim();
    const val = segment.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function setHttpOnlyCookie(
  res: express.Response,
  name: string,
  value: string,
  maxAgeSeconds = 60 * 60 * 12
): void {
  const secureFlag = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append(
    'Set-Cookie',
    `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=${maxAgeSeconds}`
  );
}

export function clearHttpOnlyCookie(res: express.Response, name: string): void {
  const secureFlag = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.append('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=0`);
}

/**
 * In-memory per-IP login rate limiter with periodic stale-entry pruning.
 */
export function createLoginRateLimiter(maxAttempts = 5, windowMs = 15 * 60 * 1000) {
  const attempts = new Map<string, number[]>();

  function getClientKey(req: express.Request): string {
    return req.ip || req.socket.remoteAddress || 'unknown';
  }

  function pruneIfLarge(now: number): void {
    if (attempts.size <= 1000) return;
    for (const [k, list] of attempts.entries()) {
      const fresh = list.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) attempts.delete(k);
      else attempts.set(k, fresh);
    }
  }

  return {
    check(req: express.Request): { allowed: boolean; retryAfterSec: number } {
      const key = getClientKey(req);
      const now = Date.now();
      const recent = (attempts.get(key) ?? []).filter((ts) => now - ts < windowMs);
      if (recent.length === 0) {
        attempts.delete(key);
        return { allowed: true, retryAfterSec: 0 };
      }
      attempts.set(key, recent);
      if (recent.length >= maxAttempts) {
        const oldest = recent[0];
        const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
        return { allowed: false, retryAfterSec };
      }
      return { allowed: true, retryAfterSec: 0 };
    },
    recordFailure(req: express.Request): void {
      const key = getClientKey(req);
      const now = Date.now();
      pruneIfLarge(now);
      const recent = (attempts.get(key) ?? []).filter((ts) => now - ts < windowMs);
      recent.push(now);
      attempts.set(key, recent);
    },
    reset(req: express.Request): void {
      attempts.delete(getClientKey(req));
    },
  };
}
