import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import {
  sbDelete,
  sbInsert,
  sbSelectSingle,
  SupabaseError,
} from '../data/supabaseClient.js';
import {
  type DbSessionRow,
  type DbUserRow,
} from '../data/supabaseStore.js';
import { TtlCache } from '../lib/cache.js';
import {
  clearHttpOnlyCookie,
  generateSessionToken,
  hashSessionToken,
  parseCookies,
  setHttpOnlyCookie,
} from '../security/auth.js';

export type SessionRole = 'admin' | 'volunteer' | 'participant' | 'gateway';

const ADMIN_COOKIE = 'hu_admin_sid';
const VOLUNTEER_COOKIE = 'hu_volunteer_sid';
const PARTICIPANT_COOKIE = 'hu_participant_sid';
const GATEWAY_COOKIE = 'hu_gateway_sid';

interface CachedSession {
  subjectId: string;
  userId: number | null;
  expiresAtMs: number;
}

// Short-lived in-memory session cache (10s TTL) to dramatically reduce user_sessions DB queries under load,
// explicitly invalidated whenever sessions are cleared or users are demoted/logged out.
const sessionCache = new TtlCache(10_000);

function sessionCacheKey(role: SessionRole, tokenHash: string): string {
  return `${role}:${tokenHash}`;
}

export function cookieNameForRole(role: SessionRole): string {
  if (role === 'admin') return ADMIN_COOKIE;
  if (role === 'volunteer') return VOLUNTEER_COOKIE;
  if (role === 'gateway') return GATEWAY_COOKIE;
  return PARTICIPANT_COOKIE;
}

export function invalidateUserRoleSessionsInCache(role: SessionRole, userId: number): void {
  // Evict cache safely on role changes / demotion
  sessionCache.deleteByPrefix(`${role}:`);
  void userId;
}

export async function revokeUserRoleSessions(role: SessionRole, userId: number): Promise<void> {
  sessionCache.deleteByPrefix(`${role}:`);
  await sbDelete('user_sessions', `role=eq.${role}&user_id=eq.${userId}`).catch(() => {});
}

export async function getSessionFromCookie(
  req: Request,
  role: SessionRole
): Promise<{ subjectId: string; userId: number | null } | null> {
  const cookies = parseCookies(req);
  const raw = cookies[cookieNameForRole(role)];
  if (!raw) return null;

  const hash = hashSessionToken(raw);
  const cacheKey = sessionCacheKey(role, hash);
  const cached = sessionCache.get<CachedSession>(cacheKey);
  if (cached && cached.expiresAtMs > Date.now()) {
    return { subjectId: cached.subjectId, userId: cached.userId };
  }

  const nowIso = new Date().toISOString();
  const match = await sbSelectSingle<DbSessionRow>(
    'user_sessions',
    `token_hash=eq.${encodeURIComponent(hash)}&role=eq.${role}&expires_at=gt.${encodeURIComponent(nowIso)}&select=*`
  );
  if (!match) return null;

  const expiresAtMs = Date.parse(match.expires_at);
  const ttl = Math.min(env.sessionCacheTtlMs, Math.max(0, expiresAtMs - Date.now()));
  if (ttl > 0) {
    sessionCache.set<CachedSession>(
      cacheKey,
      { subjectId: match.subject_id, userId: match.user_id, expiresAtMs },
      ttl
    );
  }
  return { subjectId: match.subject_id, userId: match.user_id };
}

export async function createRoleSession(
  res: Response,
  role: SessionRole,
  subjectId: string,
  userId: number | null
): Promise<void> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  // Clean up expired tokens probabilistically (~5% of logins) instead of hammering DELETE on every auth
  if (Math.random() < 0.05) {
    void sbDelete('user_sessions', `expires_at=lte.${encodeURIComponent(nowIso)}`).catch(() => {});
  }

  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const expiresAtMs = now + env.sessionTtlMs;

  await sbInsert('user_sessions', {
    token_hash: tokenHash,
    role,
    subject_id: subjectId,
    user_id: userId,
    expires_at: new Date(expiresAtMs).toISOString(),
  });

  sessionCache.set<CachedSession>(
    sessionCacheKey(role, tokenHash),
    { subjectId, userId, expiresAtMs },
    env.sessionCacheTtlMs
  );
  setHttpOnlyCookie(res, cookieNameForRole(role), rawToken);
}

export async function clearRoleSession(
  req: Request,
  res: Response,
  role: SessionRole
): Promise<void> {
  const cookies = parseCookies(req);
  const cookieName = cookieNameForRole(role);
  const raw = cookies[cookieName];
  if (raw) {
    const hash = hashSessionToken(raw);
    sessionCache.delete(sessionCacheKey(role, hash));
    await sbDelete('user_sessions', `token_hash=eq.${encodeURIComponent(hash)}`).catch(() => {});
  }
  clearHttpOnlyCookie(res, cookieName);
}

export async function logAuthAttempt(
  userId: number | null,
  emailAttempted: string,
  status: 'success' | 'already_logged_in' | 'login_failed',
  req: Request
): Promise<void> {
  await sbInsert('auth_login_logs', {
    user_id: userId,
    email_attempted: emailAttempted.slice(0, 255),
    status,
    ip_address: (req.ip || req.socket.remoteAddress || '').slice(0, 45),
  }).catch(() => {});
}

export async function requireParticipantAuth(
  req: Request,
  res: Response
): Promise<DbUserRow | null> {
  const session = await getSessionFromCookie(req, 'participant');
  if (!session || !session.userId) {
    res.status(401).json({ error: 'Participant authentication required.' });
    return null;
  }
  const user = await sbSelectSingle<DbUserRow>(
    'users',
    `user_id=eq.${session.userId}&role=eq.participant&select=*`
  );
  if (!user) {
    res.status(401).json({ error: 'Participant session invalid or expired.' });
    return null;
  }
  return user;
}

export async function isAdminRequest(req: Request): Promise<boolean> {
  const header = req.header('x-admin-key');
  if (env.adminKey && header) {
    const a = Buffer.from(header);
    const b = Buffer.from(env.adminKey);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  const sess = await getSessionFromCookie(req, 'admin');
  return Boolean(sess);
}

export async function requireAdminAuth(
  req: Request,
  res: Response,
  requirePasswordChanged = true
): Promise<DbUserRow | null> {
  const session = await getSessionFromCookie(req, 'admin');
  if (!session || !session.userId) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return null;
  }
  const admin = await sbSelectSingle<DbUserRow>(
    'users',
    `user_id=eq.${session.userId}&role=eq.admin&select=*`
  );
  if (!admin) {
    res.status(401).json({ error: 'Administrator session invalid or expired.' });
    return null;
  }
  if (requirePasswordChanged && admin.must_change_password) {
    res.status(403).json({
      error: 'Initial password change required before accessing administrator modules.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
    return null;
  }
  return admin;
}

export async function requireVolunteerAuth(
  req: Request,
  res: Response
): Promise<DbUserRow | null> {
  const session = await getSessionFromCookie(req, 'volunteer');
  if (!session || !session.userId) {
    res.status(401).json({ error: 'Volunteer authentication required.' });
    return null;
  }
  const volunteer = await sbSelectSingle<DbUserRow>(
    'users',
    `user_id=eq.${session.userId}&role=eq.volunteer&select=*`
  );
  if (!volunteer || !volunteer.active) {
    await clearRoleSession(req, res, 'volunteer');
    res.status(403).json({
      error: 'Your volunteer privileges have been demoted. Only the HackUtsav landing page is accessible.',
      demoted: true,
    });
    return null;
  }
  return volunteer;
}

// Google Sign-In RS256 JWKS verification with single-flight caching
interface GoogleJwk extends crypto.JsonWebKey {
  kid?: string;
}

const jwksCache = new TtlCache(4);

async function fetchGoogleJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  if (forceRefresh) jwksCache.delete('google_jwks');
  return jwksCache.getOrLoad('google_jwks', 60 * 60 * 1000, async () => {
    const res = await fetch(env.googleJwksUri, {
      signal: AbortSignal.timeout(env.supabaseTimeoutMs),
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch Google signing certificates (${res.status}).`);
    }
    const body = (await res.json()) as { keys?: GoogleJwk[] };
    return Array.isArray(body.keys) ? body.keys : [];
  });
}

export async function verifyGoogleIdToken(
  idToken: string,
  expectedAudience: string
): Promise<{ sub: string; email: string; name?: string }> {
  const segments = idToken.split('.');
  if (segments.length !== 3) {
    throw new Error('Invalid Google ID token format.');
  }
  const [headerB64, payloadB64, signatureB64] = segments;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Google ID token algorithm.');
  }

  let keys = await fetchGoogleJwks(false);
  let jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks(true);
    jwk = keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) {
    throw new Error('Matching Google signing key not found.');
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const signatureValid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`),
    publicKey,
    Buffer.from(signatureB64, 'base64url')
  );
  if (!signatureValid) {
    throw new Error('Invalid Google ID token signature.');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
    iss?: string;
    aud?: string;
    exp?: number;
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
    throw new Error('Invalid Google token issuer.');
  }
  if (payload.aud !== expectedAudience) {
    throw new Error('Google token audience mismatch.');
  }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
    throw new Error('Google sign-in token has expired. Please try again.');
  }
  if (payload.email_verified !== true || typeof payload.email !== 'string' || !payload.sub) {
    throw new Error('Google account email must be verified.');
  }

  return {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name.trim() : undefined,
  };
}

export function handleGatewayMigrationError(err: unknown, res: Response): boolean {
  if (
    err instanceof SupabaseError &&
    (err.code === 'PGRST205' || err.message.includes('gateway_accounts'))
  ) {
    res.status(503).json({
      error:
        'Gateway authentication table is not provisioned in Supabase yet. Run supabase/migrations/002_gateway_accounts.sql first.',
    });
    return true;
  }
  return false;
}
