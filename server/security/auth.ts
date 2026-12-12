import crypto from 'node:crypto';
import type express from 'express';
import { env } from '../config/env.js';

const ARGON_MEMORY_KIB = 65536;
const ARGON_PASSES = 3;
const ARGON_PARALLELISM = 1;
const ARGON_TAG_LEN = 32;

type Argon2Params = {
  message: string;
  nonce: Buffer;
  parallelism: number;
  tagLength: number;
  memory: number;
  passes: number;
};

type Argon2AsyncFn = (
  algorithm: 'argon2id' | 'argon2i' | 'argon2d',
  options: Argon2Params,
  callback: (err: Error | null, derivedKey: Buffer) => void
) => void;

const argon2Async = (crypto as unknown as { argon2: Argon2AsyncFn }).argon2;

// Concurrency semaphore so simultaneous login bursts do not exhaust RAM (each hash uses 64 MiB)
let activeArgon2Ops = 0;
const argon2WaitQueue: Array<() => void> = [];

async function withArgon2Permit<T>(fn: () => Promise<T>): Promise<T> {
  if (activeArgon2Ops >= env.maxConcurrentArgon2) {
    await new Promise<void>((resolve) => {
      argon2WaitQueue.push(resolve);
    });
  }
  activeArgon2Ops += 1;
  try {
    return await fn();
  } finally {
    activeArgon2Ops -= 1;
    const next = argon2WaitQueue.shift();
    if (next) next();
  }
}

function runArgon2Async(params: Argon2Params): Promise<Buffer> {
  return withArgon2Permit(
    () =>
      new Promise<Buffer>((resolve, reject) => {
        argon2Async('argon2id', params, (err, derivedKey) => {
          if (err) reject(err);
          else resolve(derivedKey);
        });
      })
  );
}

/**
 * Non-blocking Argon2id password hash executed on Node's libuv worker pool
 * with bounded memory concurrency.
 */
export async function hashPasswordArgon2id(password: string): Promise<string> {
  const nonce = crypto.randomBytes(16);
  const tag = await runArgon2Async({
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
 * Non-blocking, constant-time Argon2id password verification.
 */
export async function verifyPasswordArgon2id(
  password: string,
  encoded: string
): Promise<boolean> {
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

    const computed = await runArgon2Async({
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

let cachedQrKey: Buffer | null = null;

function getQrSigningKey(): Buffer {
  if (cachedQrKey) return cachedQrKey;
  if (env.qrSigningSecret) {
    cachedQrKey = crypto.createHash('sha256').update(env.qrSigningSecret).digest();
    return cachedQrKey;
  }
  if (!env.supabaseSecretKey) {
    throw new Error('Missing QR_SIGNING_SECRET or SUPABASE_SECRET_KEY for ticket signing.');
  }
  cachedQrKey = Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(env.supabaseSecretKey, 'utf8'),
      Buffer.from('hackutsav27-qr-salt', 'utf8'),
      Buffer.from('qr-signing-v1', 'utf8'),
      32
    )
  );
  return cachedQrKey;
}

export interface SignedTicketPayload {
  version: 'v2';
  participantId: string;
  ticketCode: string;
  sig: string;
}

/**
 * Formats ticket QR payload as clean human-readable plain text containing
 * the participant's Name and Register Number.
 */
export function formatTicketQrText(input: {
  name: string;
  participantId: string;
}): string {
  const cleanName = String(input.name || 'PARTICIPANT').replace(/[\r\n]+/g, ' ').trim();
  const cleanId = String(input.participantId || '').trim();
  return `Name: ${cleanName}\nRegister No: ${cleanId}`;
}

export function signTicketQrPayload(input: {
  participantId: string;
  name?: string;
  team?: string;
  status?: string;
  ticketCode: string;
}): string {
  if (input.name) {
    return formatTicketQrText({ name: input.name, participantId: input.participantId });
  }
  const canonical = `${input.participantId}|${input.ticketCode}`;
  const sig = crypto
    .createHmac('sha256', getQrSigningKey())
    .update(canonical)
    .digest('base64url')
    .slice(0, 24);

  return `HU27.v2.${input.participantId}.${input.ticketCode}.${sig}`;
}

export function verifyTicketQrPayload(rawQr: string): {
  valid: boolean;
  signed: boolean;
  participantId?: string;
  ticketCode?: string;
} {
  const trimmed = String(rawQr || '').trim();
  if (!trimmed) return { valid: false, signed: false };

  // Plain-text Name + Register No QR format
  const regNoMatch =
    trimmed.match(/^Register\s*No\s*:\s*([A-Za-z0-9_-]+)/im) ||
    trimmed.match(/^(HU27-P-[A-Za-z0-9_-]+)$/i);
  if (regNoMatch?.[1]) {
    return {
      valid: true,
      signed: false,
      participantId: regNoMatch[1].trim().toUpperCase(),
    };
  }

  // Compact signed v2 token: HU27.v2.<participantId>.<ticketCode>.<sig>
  if (trimmed.startsWith('HU27.v2.')) {
    const parts = trimmed.split('.');
    if (parts.length !== 5) return { valid: false, signed: true };
    const [, , participantId, ticketCode, sig] = parts;
    if (!participantId || !ticketCode || !sig) return { valid: false, signed: true };

    const canonical = `${participantId}|${ticketCode}`;
    const expected = crypto
      .createHmac('sha256', getQrSigningKey())
      .update(canonical)
      .digest('base64url')
      .slice(0, 24);

    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, signed: true };
    }
    return { valid: true, signed: true, participantId, ticketCode };
  }

  // Backward-compatible signed v1 JSON verification (rejects unsigned JSON)
  try {
    const parsed = JSON.parse(trimmed) as {
      event?: string;
      participantId?: string;
      team?: string;
      ticketCode?: string;
      sig?: string;
    };
    if (
      parsed.event !== 'HACKUTSAV_27' ||
      typeof parsed.participantId !== 'string' ||
      typeof parsed.ticketCode !== 'string' ||
      typeof parsed.sig !== 'string'
    ) {
      return { valid: false, signed: false };
    }
    const canonical = `${parsed.participantId}|${parsed.team || ''}|${parsed.ticketCode}`;
    const expected = crypto
      .createHmac('sha256', getQrSigningKey())
      .update(canonical)
      .digest('base64url')
      .slice(0, 22);
    const a = Buffer.from(parsed.sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, signed: true };
    }
    return {
      valid: true,
      signed: true,
      participantId: parsed.participantId,
      ticketCode: parsed.ticketCode,
    };
  } catch {
    return { valid: false, signed: false };
  }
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
  maxAgeSeconds = Math.floor(env.sessionTtlMs / 1000)
): void {
  const secureFlag = env.isProduction ? '; Secure' : '';
  res.append(
    'Set-Cookie',
    `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=${maxAgeSeconds}`
  );
}

export function clearHttpOnlyCookie(res: express.Response, name: string): void {
  const secureFlag = env.isProduction ? '; Secure' : '';
  res.append('Set-Cookie', `${name}=; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=0`);
}
