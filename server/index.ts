import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  deleteAvatarObject,
  downloadAvatarObject,
  sbDelete,
  sbHealthCheck,
  sbInsert,
  sbSelect,
  sbSelectSingle,
  sbUpdate,
  SupabaseError,
  uploadAvatarObject,
} from './data/supabaseClient.js';
import {
  bootstrapSupabaseStore,
  buildAdminDashboardPayload,
  buildParticipantDashboardPayload,
  buildVolunteerDashboardPayload,
  type DbAnnouncementRow,
  type DbContactMessageRow,
  type DbEventTimerRow,
  type DbGatewayAccountRow,
  type DbMealSlotRow,
  type DbParticipantRequestRow,
  type DbPaymentRow,
  type DbScheduleRow,
  type DbSessionRow,
  type DbTeamMemberRow,
  type DbTeamRow,
  type DbUserRow,
  fullNameOf,
  getLiveEventTimer,
  mapUiPaymentStatusToDb,
  participantCodeOf,
  sanitizeAdmin,
  sanitizeVolunteer,
  splitFullName,
} from './data/supabaseStore.js';
import {
  clearHttpOnlyCookie,
  createLoginRateLimiter,
  generateSessionToken,
  hashPasswordArgon2id,
  hashSessionToken,
  parseCookies,
  setHttpOnlyCookie,
  verifyPasswordArgon2id,
} from './security/auth.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const ADMIN_KEY = process.env.HACKUTSAV_ADMIN_KEY || '';
const ADMIN_COOKIE = 'hu_admin_sid';
const VOLUNTEER_COOKIE = 'hu_volunteer_sid';
const PARTICIPANT_COOKIE = 'hu_participant_sid';
const GATEWAY_COOKIE = 'hu_gateway_sid';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const allowedOrigin = process.env.CORS_ORIGIN || '';
const allowedOriginList = allowedOrigin
  ? allowedOrigin.split(',').map((o) => o.trim()).filter(Boolean)
  : [];

app.use(
  cors({
    origin: allowedOriginList.length > 0 ? allowedOriginList : false,
    credentials: true,
  })
);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' https://accounts.google.com/gsi/client",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://lh3.googleusercontent.com",
      "connect-src 'self' https://accounts.google.com",
      "frame-src https://accounts.google.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );

  // Same-origin CSRF protection for state-changing requests
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
    const originHeader = req.headers.origin;
    if (originHeader) {
      const host = req.headers.host || '';
      const sameHost =
        originHeader === `http://${host}` || originHeader === `https://${host}`;
      const explicitlyAllowed = allowedOriginList.includes(originHeader);
      const devProxyOrigin =
        process.env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]):(3001|417\d|517\d)$/.test(originHeader);
      if (!sameHost && !explicitlyAllowed && !devProxyOrigin) {
        res.status(403).json({ error: 'Forbidden: cross-site request origin rejected.' });
        return;
      }
    }
  }
  next();
});
app.use(express.json({ limit: '1mb' }));

const gatewayLoginLimiter = createLoginRateLimiter(10, 15 * 60 * 1000);
const adminLoginLimiter = createLoginRateLimiter(5, 15 * 60 * 1000);
const volunteerLoginLimiter = createLoginRateLimiter(8, 15 * 60 * 1000);
const participantLoginLimiter = createLoginRateLimiter(10, 15 * 60 * 1000);
const registerLimiter = createLoginRateLimiter(8, 15 * 60 * 1000);
const passwordChangeLimiter = createLoginRateLimiter(5, 15 * 60 * 1000);
const supportLimiter = createLoginRateLimiter(15, 15 * 60 * 1000);
const uploadLimiter = createLoginRateLimiter(20, 15 * 60 * 1000);

const paramStr = (val: string | string[] | undefined): string =>
  (Array.isArray(val) ? val[0] : val) ?? '';

const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

// SSE subscribers for real-time timer & data propagation
const sseClients = new Set<Response>();

async function broadcastTimer(): Promise<void> {
  try {
    const snapshot = await getLiveEventTimer();
    const data = `event: timer\ndata: ${JSON.stringify(snapshot)}\n\n`;
    for (const client of sseClients) {
      try {
        client.write(data);
      } catch {
        sseClients.delete(client);
      }
    }
  } catch {
    // ignore broadcast errors
  }
}

function broadcastSync(scope = 'all'): void {
  const roleMsg = `event: roleSync\ndata: ${JSON.stringify({ scope, ts: Date.now() })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(roleMsg);
    } catch {
      sseClients.delete(client);
    }
  }
}

type DetectedImage = {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
};

function detectImageFormat(buf: Buffer): DetectedImage | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  return null;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function cookieNameForRole(role: 'admin' | 'volunteer' | 'participant' | 'gateway'): string {
  if (role === 'admin') return ADMIN_COOKIE;
  if (role === 'volunteer') return VOLUNTEER_COOKIE;
  if (role === 'gateway') return GATEWAY_COOKIE;
  return PARTICIPANT_COOKIE;
}

async function getSessionFromCookie(
  req: Request,
  role: 'admin' | 'volunteer' | 'participant' | 'gateway'
): Promise<{ subjectId: string; userId: number | null } | null> {
  const cookies = parseCookies(req);
  const raw = cookies[cookieNameForRole(role)];
  if (!raw) return null;
  const hash = hashSessionToken(raw);
  const nowIso = new Date().toISOString();
  const match = await sbSelectSingle<DbSessionRow>(
    'user_sessions',
    `token_hash=eq.${encodeURIComponent(hash)}&role=eq.${role}&expires_at=gt.${encodeURIComponent(nowIso)}&select=*`
  );
  if (!match) return null;
  return { subjectId: match.subject_id, userId: match.user_id };
}

async function createRoleSession(
  res: Response,
  role: 'admin' | 'volunteer' | 'participant' | 'gateway',
  subjectId: string,
  userId: number | null
): Promise<void> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  await sbDelete('user_sessions', `expires_at=lte.${encodeURIComponent(nowIso)}`).catch(() => {});
  const rawToken = generateSessionToken();
  await sbInsert('user_sessions', {
    token_hash: hashSessionToken(rawToken),
    role,
    subject_id: subjectId,
    user_id: userId,
    expires_at: new Date(now + SESSION_TTL_MS).toISOString(),
  });
  setHttpOnlyCookie(res, cookieNameForRole(role), rawToken);
}

async function clearRoleSession(
  req: Request,
  res: Response,
  role: 'admin' | 'volunteer' | 'participant' | 'gateway'
): Promise<void> {
  const cookies = parseCookies(req);
  const cookieName = cookieNameForRole(role);
  const raw = cookies[cookieName];
  if (raw) {
    const hash = hashSessionToken(raw);
    await sbDelete('user_sessions', `token_hash=eq.${encodeURIComponent(hash)}`).catch(() => {});
  }
  clearHttpOnlyCookie(res, cookieName);
}

async function logAuthAttempt(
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

async function requireParticipantAuth(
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

async function isAdminRequest(req: Request): Promise<boolean> {
  const header = req.header('x-admin-key');
  if (ADMIN_KEY && header) {
    const a = Buffer.from(header);
    const b = Buffer.from(ADMIN_KEY);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }
  const sess = await getSessionFromCookie(req, 'admin');
  return Boolean(sess);
}

async function requireAdminAuth(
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

async function requireVolunteerAuth(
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

// ============================================================================
// HEALTH, REAL-TIME EVENTS & SHARED READ-ONLY TIMER
// ============================================================================

app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    const dbOk = await sbHealthCheck();
    res.status(dbOk ? 200 : 503).json({
      ok: dbOk,
      service: 'hackutsav-27-api',
      db: 'supabase',
      timestamp: new Date().toISOString(),
    });
  })
);

app.get('/api/events', (req, res) => {
  if (sseClients.size >= 500) {
    res.status(503).json({ error: 'Too many active event streams.' });
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

app.get(
  '/api/timer',
  asyncHandler(async (_req, res) => {
    await bootstrapSupabaseStore();
    res.json(await getLiveEventTimer());
  })
);

app.get(
  '/api/session',
  asyncHandler(async (req, res) => {
    await bootstrapSupabaseStore();
    const [gSess, pSess, vSess, aSess] = await Promise.all([
      getSessionFromCookie(req, 'gateway'),
      getSessionFromCookie(req, 'participant'),
      getSessionFromCookie(req, 'volunteer'),
      getSessionFromCookie(req, 'admin'),
    ]);

    const [gAcc, pUser, vUser, aUser] = await Promise.all([
      gSess?.subjectId
        ? sbSelectSingle<DbGatewayAccountRow>(
            'gateway_accounts',
            `gateway_code=eq.${encodeURIComponent(gSess.subjectId)}&select=gateway_id`
          ).catch(() => null)
        : null,
      pSess?.userId
        ? sbSelectSingle<DbUserRow>('users', `user_id=eq.${pSess.userId}&role=eq.participant&select=user_id`)
        : null,
      vSess?.userId
        ? sbSelectSingle<DbUserRow>('users', `user_id=eq.${vSess.userId}&role=eq.volunteer&active=eq.true&select=user_id`)
        : null,
      aSess?.userId
        ? sbSelectSingle<DbUserRow>('users', `user_id=eq.${aSess.userId}&role=eq.admin&select=user_id,must_change_password`)
        : null,
    ]);

    res.json({
      gateway: Boolean(gAcc),
      participant: Boolean(pUser),
      volunteer: Boolean(vUser),
      admin: Boolean(aUser),
      adminMustChangePassword: Boolean(aUser?.must_change_password),
    });
  })
);

// ============================================================================
// PORTAL ENTRY GATEWAY AUTHENTICATION & GOOGLE / GMAIL SIGN-IN (SUPABASE)
// ============================================================================

function resolveGoogleClientId(): string {
  const fromEnv = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  if (fromEnv) return fromEnv;

  const envPath = path.resolve(process.cwd(), '.env');
  if (fs.existsSync(envPath)) {
    try {
      const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const match = trimmed.match(/^(?:GOOGLE_CLIENT_ID|VITE_GOOGLE_CLIENT_ID)\s*=\s*(.+)$/);
        if (match) {
          return match[1].trim().replace(/^['"]|['"]$/g, '');
        }
      }
    } catch {
      // ignore .env read error
    }
  }
  return '';
}

interface GoogleJwk extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
}

let cachedGoogleJwks: GoogleJwk[] = [];
let cachedGoogleJwksExpiresAt = 0;

async function fetchGoogleJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  if (!forceRefresh && cachedGoogleJwks.length > 0 && Date.now() < cachedGoogleJwksExpiresAt) {
    return cachedGoogleJwks;
  }
  const resp = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!resp.ok) {
    throw new Error(`Unable to fetch Google public keys (${resp.status}).`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const data = (await resp.json()) as { keys?: GoogleJwk[] };
  cachedGoogleJwks = Array.isArray(data.keys) ? data.keys : [];
  cachedGoogleJwksExpiresAt = Date.now() + Math.max(60, ttlSec) * 1000;
  return cachedGoogleJwks;
}

async function verifyGoogleIdToken(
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

function handleGatewayMigrationError(err: unknown, res: Response): boolean {
  if (
    err instanceof SupabaseError &&
    (err.code === 'PGRST205' || err.message.includes('gateway_accounts'))
  ) {
    res.status(503).json({
      error: 'Gateway database table is not initialized yet. Run supabase/migrations/002_gateway_accounts.sql in Supabase SQL Editor.',
    });
    return true;
  }
  return false;
}

app.get('/api/gateway/config', (_req, res) => {
  const googleClientId = resolveGoogleClientId();
  res.json({
    googleClientId,
    googleEnabled: Boolean(googleClientId),
  });
});

function redirectPathForRole(
  role: 'admin' | 'volunteer' | 'participant' | 'gateway',
  landingOnly = false
): string {
  if (role === 'admin') return '/admin';
  if (role === 'volunteer') return landingOnly ? '/landing' : '/volunteer';
  if (role === 'participant') return '/participant/dashboard';
  return '/participant/login';
}

async function resolveUserByIdentifier(identifier: string): Promise<DbUserRow | null> {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) return null;
  const allUsers = await sbSelect<DbUserRow>('users', 'select=*');
  return (
    allUsers.find(
      (u) =>
        u.email.toLowerCase() === normalized ||
        (u.username || '').toLowerCase() === normalized ||
        (u.participant_code || '').toLowerCase() === normalized
    ) ?? null
  );
}

function gatewaySubjectForUser(user: DbUserRow): string {
  if (user.role === 'admin') return user.username || 'admin';
  return participantCodeOf(user);
}

function displayNameForUser(user: DbUserRow): string {
  return [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email;
}

function sessionAccountForUser(user: DbUserRow, provider: 'local' | 'google' = 'local') {
  const role = user.role;
  const landingOnly = role === 'volunteer' && !user.active;
  const subjectId = gatewaySubjectForUser(user);
  return {
    authenticated: true as const,
    role,
    landingOnly,
    redirectTo: redirectPathForRole(role, landingOnly),
    account: {
      id: subjectId,
      email: user.email,
      name: displayNameForUser(user),
      provider,
      role,
      landingOnly,
    },
  };
}

async function issueUnifiedUserSession(
  req: Request,
  res: Response,
  user: DbUserRow,
  provider: 'local' | 'google' = 'local'
) {
  const role = user.role;
  const landingOnly = role === 'volunteer' && !user.active;
  const subjectId = gatewaySubjectForUser(user);
  const nowIso = new Date().toISOString();

  await sbUpdate('users', `user_id=eq.${user.user_id}`, { last_login_at: nowIso });
  if (landingOnly) {
    await clearRoleSession(req, res, 'volunteer');
  } else {
    await createRoleSession(res, role, subjectId, user.user_id);
  }
  await createRoleSession(res, 'gateway', subjectId, user.user_id);

  gatewayLoginLimiter.reset(req);
  if (role === 'admin') adminLoginLimiter.reset(req);
  else if (role === 'volunteer') volunteerLoginLimiter.reset(req);
  else participantLoginLimiter.reset(req);

  await logAuthAttempt(user.user_id, user.email, 'success', req);

  return sessionAccountForUser(user, provider);
}

async function createPendingVolunteerAccount(
  email: string,
  password: string | null,
  displayName?: string
): Promise<DbUserRow> {
  const localPart = email.split('@')[0] || 'volunteer';
  const baseUname = localPart.replace(/[^a-z0-9._-]/gi, '').toLowerCase() || 'crew';
  const uname = `${baseUname}.${crypto.randomBytes(2).toString('hex')}`;
  const fullName = (displayName || localPart).trim().toUpperCase();
  const { firstName, lastName } = splitFullName(fullName);
  const vCode = `HC27-V-${crypto.randomInt(200, 999)}`;

  const [created] = await sbInsert<DbUserRow>('users', {
    role: 'volunteer',
    first_name: firstName,
    last_name: lastName,
    email,
    contact_number: null,
    participant_code: vCode,
    username: uname,
    password_hash: password ? hashPasswordArgon2id(password) : null,
    display_role: 'PENDING VOLUNTEER',
    responsibilities: [],
    shift: 'TBD',
    zone: 'UNASSIGNED',
    bio: '',
    active: false,
  });
  return created;
}

app.get(
  '/api/gateway/session',
  asyncHandler(async (req, res) => {
    try {
      await bootstrapSupabaseStore();

      const adminSess = await getSessionFromCookie(req, 'admin');
      if (adminSess?.userId) {
        const admin = await sbSelectSingle<DbUserRow>(
          'users',
          `user_id=eq.${adminSess.userId}&role=eq.admin&select=*`
        );
        if (admin) {
          res.json(sessionAccountForUser(admin));
          return;
        }
      }

      const volunteerSess = await getSessionFromCookie(req, 'volunteer');
      if (volunteerSess?.userId) {
        const volunteer = await sbSelectSingle<DbUserRow>(
          'users',
          `user_id=eq.${volunteerSess.userId}&role=eq.volunteer&select=*`
        );
        if (volunteer) {
          if (!volunteer.active) {
            await clearRoleSession(req, res, 'volunteer');
            await createRoleSession(res, 'gateway', gatewaySubjectForUser(volunteer), volunteer.user_id);
          }
          res.json(sessionAccountForUser(volunteer));
          return;
        }
      }

      const participantSess = await getSessionFromCookie(req, 'participant');
      if (participantSess?.userId) {
        const participant = await sbSelectSingle<DbUserRow>(
          'users',
          `user_id=eq.${participantSess.userId}&role=eq.participant&select=*`
        );
        if (participant) {
          res.json(sessionAccountForUser(participant));
          return;
        }
      }

      const gSess = await getSessionFromCookie(req, 'gateway');
      if (!gSess?.subjectId) {
        res.json({ authenticated: false, account: null });
        return;
      }

      if (gSess.userId) {
        const user = await sbSelectSingle<DbUserRow>(
          'users',
          `user_id=eq.${gSess.userId}&select=*`
        );
        if (user) {
          if (user.role === 'volunteer' && user.active) {
            await createRoleSession(res, 'volunteer', gatewaySubjectForUser(user), user.user_id);
          } else if (user.role === 'volunteer' && !user.active) {
            await clearRoleSession(req, res, 'volunteer');
          }
          res.json(sessionAccountForUser(user));
          return;
        }
      }

      const account = await sbSelectSingle<DbGatewayAccountRow>(
        'gateway_accounts',
        `gateway_code=eq.${encodeURIComponent(gSess.subjectId)}&select=*`
      );
      if (!account) {
        res.json({ authenticated: false, account: null });
        return;
      }

      res.json({
        authenticated: true,
        role: 'gateway',
        landingOnly: false,
        redirectTo: '/participant/login',
        account: {
          id: account.gateway_code,
          email: account.email,
          name: account.display_name ?? undefined,
          provider: account.provider,
          role: 'gateway',
          landingOnly: false,
        },
      });
    } catch (err) {
      if (handleGatewayMigrationError(err, res)) return;
      throw err;
    }
  })
);

app.post(
  '/api/gateway/signup',
  asyncHandler(async (req, res) => {
    const rateCheck = gatewayLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many requests. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }

    const { email, password, acceptedTerms, portalRole } = req.body ?? {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const selectedRole = portalRole === 'volunteer' ? 'volunteer' : 'participant';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (acceptedTerms !== true) {
      res.status(400).json({ error: 'You must agree to the Terms & Conditions to continue.' });
      return;
    }

    try {
      await bootstrapSupabaseStore();
      const existingUser = await sbSelectSingle<DbUserRow>(
        'users',
        `email=eq.${encodeURIComponent(cleanEmail)}&select=user_id`
      );
      if (existingUser) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const existing = await sbSelectSingle<DbGatewayAccountRow>(
        'gateway_accounts',
        `email=eq.${encodeURIComponent(cleanEmail)}&select=gateway_id`
      );
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      if (selectedRole === 'volunteer') {
        const createdVolunteer = await createPendingVolunteerAccount(cleanEmail, cleanPass);
        const sessionPayload = await issueUnifiedUserSession(req, res, createdVolunteer, 'local');
        broadcastSync('volunteers');
        res.status(201).json(sessionPayload);
        return;
      }

      const gatewayCode = `GW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const nowIso = new Date().toISOString();
      const [created] = await sbInsert<DbGatewayAccountRow>('gateway_accounts', {
        gateway_code: gatewayCode,
        email: cleanEmail,
        provider: 'local',
        password_hash: hashPasswordArgon2id(cleanPass),
        accepted_terms_at: nowIso,
        last_login_at: nowIso,
      });

      gatewayLoginLimiter.reset(req);
      await createRoleSession(res, 'gateway', created.gateway_code, null);
      await logAuthAttempt(null, cleanEmail, 'success', req);

      res.status(201).json({
        authenticated: true,
        role: 'gateway',
        landingOnly: false,
        redirectTo: '/participant/login',
        account: {
          id: created.gateway_code,
          email: created.email,
          provider: created.provider,
          role: 'gateway',
          landingOnly: false,
        },
      });
    } catch (err) {
      if (handleGatewayMigrationError(err, res)) return;
      throw err;
    }
  })
);

app.post(
  '/api/gateway/login',
  asyncHandler(async (req, res) => {
    const rateCheck = gatewayLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many login attempts. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }

    const { email, password, acceptedTerms, portalRole } = req.body ?? {};
    const cleanIdentifier = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const selectedRole: 'participant' | 'volunteer' | null =
      portalRole === 'participant' || portalRole === 'volunteer' ? portalRole : null;

    if (!cleanIdentifier || !cleanPass) {
      res.status(400).json({ error: 'Account ID/email and password are required.' });
      return;
    }
    if (acceptedTerms !== true) {
      res.status(400).json({ error: 'You must agree to the Terms & Conditions to continue.' });
      return;
    }

    try {
      await bootstrapSupabaseStore();
      const matchedUser = await resolveUserByIdentifier(cleanIdentifier);
      if (matchedUser) {
        if (!matchedUser.password_hash || !verifyPasswordArgon2id(cleanPass, matchedUser.password_hash)) {
          gatewayLoginLimiter.recordFailure(req);
          await logAuthAttempt(matchedUser.user_id, cleanIdentifier, 'login_failed', req);
          res.status(401).json({ error: 'Invalid credentials. Please check your ID and password.' });
          return;
        }

        if (matchedUser.role !== 'admin' && selectedRole && matchedUser.role !== selectedRole) {
          res.status(403).json({
            error:
              matchedUser.role === 'volunteer'
                ? 'This is a HACKCREW Volunteer account. Please select VOLUNTEER on the selector above.'
                : 'This account is registered as a Participant. Please select PARTICIPANT on the selector above.',
          });
          return;
        }

        const sessionPayload = await issueUnifiedUserSession(req, res, matchedUser, 'local');
        res.json(sessionPayload);
        return;
      }

      const account = await sbSelectSingle<DbGatewayAccountRow>(
        'gateway_accounts',
        `email=eq.${encodeURIComponent(cleanIdentifier)}&select=*`
      );
      if (account && account.provider === 'google' && !account.password_hash) {
        res.status(401).json({
          error: 'This account uses Sign in with Google. Please continue with Google.',
        });
        return;
      }
      if (!account || !account.password_hash || !verifyPasswordArgon2id(cleanPass, account.password_hash)) {
        gatewayLoginLimiter.recordFailure(req);
        await logAuthAttempt(null, cleanIdentifier, 'login_failed', req);
        res.status(401).json({ error: 'Invalid credentials. Please check your ID and password.' });
        return;
      }

      if (selectedRole === 'volunteer') {
        res.status(403).json({
          error: 'This account is registered under Participant onboarding. Please select PARTICIPANT above.',
        });
        return;
      }

      gatewayLoginLimiter.reset(req);
      const nowIso = new Date().toISOString();
      await sbUpdate('gateway_accounts', `gateway_id=eq.${account.gateway_id}`, {
        accepted_terms_at: nowIso,
        last_login_at: nowIso,
      });
      await createRoleSession(res, 'gateway', account.gateway_code, null);
      await logAuthAttempt(null, cleanIdentifier, 'success', req);

      res.json({
        authenticated: true,
        role: 'gateway',
        landingOnly: false,
        redirectTo: '/participant/login',
        account: {
          id: account.gateway_code,
          email: account.email,
          name: account.display_name ?? undefined,
          provider: account.provider,
          role: 'gateway',
          landingOnly: false,
        },
      });
    } catch (err) {
      if (handleGatewayMigrationError(err, res)) return;
      throw err;
    }
  })
);

app.post(
  '/api/gateway/google',
  asyncHandler(async (req, res) => {
    const rateCheck = gatewayLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many requests. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }

    const googleClientId = resolveGoogleClientId();
    if (!googleClientId) {
      res.status(503).json({
        error: 'Google Sign-In is not configured on the server. Set GOOGLE_CLIENT_ID to enable it.',
      });
      return;
    }

    const { credential, acceptedTerms, portalRole } = req.body ?? {};
    const selectedRole: 'participant' | 'volunteer' | null =
      portalRole === 'participant' || portalRole === 'volunteer' ? portalRole : null;
    if (acceptedTerms !== true) {
      res.status(400).json({ error: 'You must agree to the Terms & Conditions to continue.' });
      return;
    }
    if (!credential || typeof credential !== 'string') {
      res.status(400).json({ error: 'Missing Google sign-in credential.' });
      return;
    }

    try {
      await bootstrapSupabaseStore();
      const verified = await verifyGoogleIdToken(credential, googleClientId);
      const nowIso = new Date().toISOString();

      let account = await sbSelectSingle<DbGatewayAccountRow>(
        'gateway_accounts',
        `or=(google_sub.eq.${encodeURIComponent(verified.sub)},email.eq.${encodeURIComponent(verified.email)})&select=*`
      );

      if (!account) {
        const gatewayCode = `GW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const [created] = await sbInsert<DbGatewayAccountRow>('gateway_accounts', {
          gateway_code: gatewayCode,
          email: verified.email,
          display_name: verified.name ?? null,
          provider: 'google',
          google_sub: verified.sub,
          accepted_terms_at: nowIso,
          last_login_at: nowIso,
        });
        account = created;
      } else {
        const [updated] = await sbUpdate<DbGatewayAccountRow>(
          'gateway_accounts',
          `gateway_id=eq.${account.gateway_id}`,
          {
            google_sub: verified.sub,
            display_name: verified.name ?? account.display_name,
            accepted_terms_at: nowIso,
            last_login_at: nowIso,
          }
        );
        account = updated;
      }

      const matchedUser = await resolveUserByIdentifier(verified.email);
      if (matchedUser) {
        if (matchedUser.role !== 'admin' && selectedRole && matchedUser.role !== selectedRole) {
          res.status(403).json({
            error:
              matchedUser.role === 'volunteer'
                ? 'This Google account is linked to a HACKCREW Volunteer. Please select VOLUNTEER above.'
                : 'This Google account is registered as a Participant. Please select PARTICIPANT above.',
          });
          return;
        }
        const sessionPayload = await issueUnifiedUserSession(req, res, matchedUser, 'google');
        res.json(sessionPayload);
        return;
      }

      if (selectedRole === 'volunteer') {
        const createdVolunteer = await createPendingVolunteerAccount(
          verified.email,
          null,
          verified.name
        );
        const sessionPayload = await issueUnifiedUserSession(req, res, createdVolunteer, 'google');
        broadcastSync('volunteers');
        res.json(sessionPayload);
        return;
      }

      gatewayLoginLimiter.reset(req);
      await createRoleSession(res, 'gateway', account.gateway_code, null);
      await logAuthAttempt(null, verified.email, 'success', req);

      res.json({
        authenticated: true,
        role: 'gateway',
        landingOnly: false,
        redirectTo: '/participant/login',
        account: {
          id: account.gateway_code,
          email: account.email,
          name: account.display_name ?? undefined,
          provider: account.provider,
          role: 'gateway',
          landingOnly: false,
        },
      });
    } catch (err) {
      if (handleGatewayMigrationError(err, res)) return;
      gatewayLoginLimiter.recordFailure(req);
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Google authentication verification failed.',
      });
    }
  })
);

app.post(
  '/api/gateway/logout',
  asyncHandler(async (req, res) => {
    await Promise.all([
      clearRoleSession(req, res, 'gateway'),
      clearRoleSession(req, res, 'participant'),
      clearRoleSession(req, res, 'volunteer'),
      clearRoleSession(req, res, 'admin'),
    ]);
    res.json({ authenticated: false });
  })
);

// ============================================================================
// PARTICIPANT AUTHENTICATION & PROTECTED ROUTES
// ============================================================================

app.post(
  '/api/auth/register',
  asyncHandler(async (req, res) => {
    const rateCheck = registerLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many registration requests. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }
    registerLimiter.recordFailure(req);

    await bootstrapSupabaseStore();

    const {
      name,
      email,
      password,
      phone,
      college,
      branch,
      year,
      role,
      teamMode,
      teamName,
      domain,
      projectName,
      teamCode,
    } = req.body ?? {};

    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const cleanPhone = String(phone || '').trim();
    const cleanCollege = String(college || '').trim();
    const cleanBranch = String(branch || 'Computer Science & Engineering').trim();
    const cleanYear = String(year || '3rd Year (B.Tech)').trim();

    if (!cleanName || cleanName.length < 2) {
      res.status(400).json({ error: 'Full name is required (min 2 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanPass.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = await sbSelectSingle<DbUserRow>(
      'users',
      `email=eq.${encodeURIComponent(cleanEmail)}&select=user_id`
    );
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    // Validate team setup before inserting user so we don't leave orphan users on invalid team code
    let joinTeam: DbTeamRow | null = null;
    if (teamMode === 'join' && String(teamCode || '').trim()) {
      const code = String(teamCode).trim().toUpperCase();
      const teams = await sbSelect<DbTeamRow>('teams', 'select=*');
      joinTeam =
        teams.find(
          (t) =>
            (t.team_code || '').toUpperCase() === code ||
            `TEAM-${t.team_id}` === code
        ) ?? null;

      if (!joinTeam) {
        res.status(404).json({ error: `No registered team found with code "${code}".` });
        return;
      }
      const currentMembers = await sbSelect<DbTeamMemberRow>(
        'team_members',
        `team_id=eq.${joinTeam.team_id}&select=team_member_id`
      );
      if (currentMembers.length >= (joinTeam.max_members || 4)) {
        res.status(400).json({ error: `Team ${joinTeam.team_name} has already reached max capacity (4).` });
        return;
      }
    } else {
      const cleanTeamName = String(teamName || `${cleanName.split(' ')[0]} SQUAD`)
        .trim()
        .toUpperCase();
      const dupTeam = await sbSelectSingle<DbTeamRow>(
        'teams',
        `team_name=eq.${encodeURIComponent(cleanTeamName)}&select=team_id`
      );
      if (dupTeam) {
        res.status(409).json({ error: `Team "${cleanTeamName}" already exists. Choose a different name or join it.` });
        return;
      }
    }

    const pCode = `HU27-P-${crypto.randomInt(1000, 9999)}`;
    const { firstName, lastName } = splitFullName(cleanName);
    const [createdUser] = await sbInsert<DbUserRow>('users', {
      role: 'participant',
      first_name: firstName,
      last_name: lastName,
      email: cleanEmail,
      contact_number: cleanPhone || '+91 98000 00000',
      college_name: cleanCollege || 'Tech Institute',
      participant_code: pCode,
      password_hash: hashPasswordArgon2id(cleanPass),
      display_role: String(role || 'TEAM LEAD // BUILDER').trim().toUpperCase(),
      branch: cleanBranch,
      academic_year: cleanYear,
      t_shirt_size: 'L',
      dietary_preference: 'Veg',
      skills: ['Full-Stack', 'Innovation'],
      bio: 'Registered HackUtsav 27 participant.',
      check_in_status: 'Not Checked In',
      active: true,
    });

    let targetTeam: DbTeamRow;
    if (joinTeam) {
      targetTeam = joinTeam;
      await sbInsert('team_members', {
        team_id: joinTeam.team_id,
        user_id: createdUser.user_id,
        invited_email: cleanEmail,
        invite_status: 'accepted',
        joined_at: new Date().toISOString(),
        member_code: pCode,
        member_name: cleanName,
        member_role: String(role || 'Core Developer').trim(),
        phone: cleanPhone || '+91 98000 00000',
        college: cleanCollege || 'Tech Institute',
        branch: cleanBranch,
        is_leader: false,
      });
      const membersNow = await sbSelect<DbTeamMemberRow>(
        'team_members',
        `team_id=eq.${joinTeam.team_id}&select=team_member_id`
      );
      await sbUpdate('teams', `team_id=eq.${joinTeam.team_id}`, { team_size: membersNow.length });
    } else {
      const cleanTeamName = String(teamName || `${cleanName.split(' ')[0]} SQUAD`)
        .trim()
        .toUpperCase();
      const cleanDomain = String(domain || 'AI & AUTOMATION').trim().toUpperCase();
      const cleanProject = String(projectName || 'NEXT ERA BUILD').trim().toUpperCase();
      const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const prefix = cleanTeamName.replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'SQUAD';
      const newCode = `HU27-${prefix}-${suffix}`;
      const assignedBay = `BAY-${crypto.randomInt(25, 55)} // SECTOR C`;

      const [createdTeam] = await sbInsert<DbTeamRow>('teams', {
        team_name: cleanTeamName,
        domain_theme: cleanDomain,
        project_name: cleanProject,
        team_leader_id: createdUser.user_id,
        team_size: 1,
        team_code: newCode,
        project_summary: 'Registered hackathon build project.',
        repo_url: '',
        registration_status: 'Pending',
        payment_status: 'Pending',
        table_number: assignedBay,
        mentor_assigned: 'Pending Assignment',
        max_members: 4,
      });
      targetTeam = createdTeam;

      await sbInsert('team_members', {
        team_id: createdTeam.team_id,
        user_id: createdUser.user_id,
        invited_email: cleanEmail,
        invite_status: 'accepted',
        joined_at: new Date().toISOString(),
        member_code: pCode,
        member_name: cleanName,
        member_role: String(role || 'Team Lead').trim(),
        phone: cleanPhone || '+91 98000 00000',
        college: cleanCollege || 'Tech Institute',
        branch: cleanBranch,
        is_leader: true,
      });
    }

    const ticketCode = `HU27-PASS-${pCode.slice(-4)}-${crypto.randomInt(10, 99)}`;
    await sbInsert('tickets', {
      user_id: createdUser.user_id,
      unique_code: ticketCode,
      team_id: targetTeam.team_id,
      entry_status: 'pending',
      pass_type: 'FULL ACCESS // 24-HR HACKER PASS',
      seat_zone: targetTeam.table_number,
      qr_payload: JSON.stringify({
        event: 'HACKUTSAV_27',
        participantId: pCode,
        ticketCode,
        team: targetTeam.team_name,
        status: targetTeam.registration_status.toUpperCase(),
      }),
      registration_status: targetTeam.registration_status,
      gate_pass_pin: String(crypto.randomInt(1000, 9999)),
    });

    await createRoleSession(res, 'participant', pCode, createdUser.user_id);
    await logAuthAttempt(createdUser.user_id, cleanEmail, 'success', req);
    broadcastSync('teams');

    const dashboard = await buildParticipantDashboardPayload(createdUser.user_id);
    res.status(201).json({ authenticated: true, dashboard });
  })
);

app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const rateCheck = participantLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many login attempts. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }

    await bootstrapSupabaseStore();
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email address and password are required.' });
      return;
    }

    const normalized = String(email).trim().toLowerCase();
    const allMatches = await sbSelect<DbUserRow>('users', 'select=*');
    const account = allMatches.find(
      (a) =>
        a.role === 'participant' &&
        (a.email.toLowerCase() === normalized ||
          (a.participant_code || '').toLowerCase() === normalized)
    );

    if (!account) {
      const otherRoleAccount = allMatches.find(
        (a) =>
          a.role !== 'participant' &&
          (a.email.toLowerCase() === normalized ||
            (a.username || '').toLowerCase() === normalized ||
            (a.participant_code || '').toLowerCase() === normalized)
      );
      if (
        otherRoleAccount?.password_hash &&
        verifyPasswordArgon2id(String(password), otherRoleAccount.password_hash)
      ) {
        const portalPath = otherRoleAccount.role === 'admin' ? '/admin/login' : '/volunteer/login';
        const roleLabel = otherRoleAccount.role === 'admin' ? 'Administrator' : 'HACKCREW Volunteer';
        res.status(403).json({
          error: `This is a ${roleLabel} account. Please sign in at ${portalPath}.`,
        });
        return;
      }
    }

    if (!account || !account.password_hash || !verifyPasswordArgon2id(String(password), account.password_hash)) {
      participantLoginLimiter.recordFailure(req);
      await logAuthAttempt(account?.user_id ?? null, normalized, 'login_failed', req);
      res.status(401).json({ error: 'Invalid participant email or password.' });
      return;
    }

    participantLoginLimiter.reset(req);
    await sbUpdate('users', `user_id=eq.${account.user_id}`, {
      last_login_at: new Date().toISOString(),
    });
    await createRoleSession(res, 'participant', participantCodeOf(account), account.user_id);
    await logAuthAttempt(account.user_id, normalized, 'success', req);

    const dashboard = await buildParticipantDashboardPayload(account.user_id);
    res.json({ authenticated: true, dashboard });
  })
);

app.post(
  '/api/auth/logout',
  asyncHandler(async (req, res) => {
    await Promise.all([
      clearRoleSession(req, res, 'participant'),
      clearRoleSession(req, res, 'gateway'),
    ]);
    res.json({ authenticated: false });
  })
);

app.get(
  '/api/dashboard',
  asyncHandler(async (req, res) => {
    await bootstrapSupabaseStore();
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    const payload = await buildParticipantDashboardPayload(user.user_id);
    if (!payload) {
      res.status(404).json({ error: 'Participant account not found.' });
      return;
    }
    res.json(payload);
  })
);

app.patch(
  '/api/participant',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const updates = req.body ?? {};
    const patch: Record<string, unknown> = {};

    if (typeof updates.name === 'string' && updates.name.trim()) {
      const cleanName = updates.name.trim().slice(0, 120);
      const { firstName, lastName } = splitFullName(cleanName);
      patch.first_name = firstName;
      patch.last_name = lastName;
    }
    if (typeof updates.role === 'string' && updates.role.trim()) {
      patch.display_role = updates.role.trim().slice(0, 120);
    }
    if (typeof updates.phone === 'string') patch.contact_number = updates.phone.trim().slice(0, 30);
    if (typeof updates.college === 'string') patch.college_name = updates.college.trim().slice(0, 200);
    if (typeof updates.branch === 'string') patch.branch = updates.branch.trim().slice(0, 120);
    if (typeof updates.year === 'string') patch.academic_year = updates.year.trim().slice(0, 60);
    if (typeof updates.bio === 'string') patch.bio = updates.bio.trim().slice(0, 500);

    if (updates.github !== undefined) {
      const url = sanitizeHttpUrl(updates.github);
      if (url === null) {
        res.status(400).json({ error: 'GitHub URL must be a valid http(s) URL.' });
        return;
      }
      patch.github_url = url;
    }
    if (updates.linkedin !== undefined) {
      const url = sanitizeHttpUrl(updates.linkedin);
      if (url === null) {
        res.status(400).json({ error: 'LinkedIn URL must be a valid http(s) URL.' });
        return;
      }
      patch.linkedin_url = url;
    }
    if (updates.portfolio !== undefined) {
      const url = sanitizeHttpUrl(updates.portfolio);
      if (url === null) {
        res.status(400).json({ error: 'Portfolio URL must be a valid http(s) URL.' });
        return;
      }
      patch.portfolio_url = url;
    }
    if (updates.tShirtSize !== undefined) {
      if (!['S', 'M', 'L', 'XL', 'XXL'].includes(updates.tShirtSize)) {
        res.status(400).json({ error: 'Invalid T-shirt size.' });
        return;
      }
      patch.t_shirt_size = updates.tShirtSize;
    }
    if (updates.dietaryPreference !== undefined) {
      if (!['Veg', 'Non-Veg', 'Vegan', 'Jain'].includes(updates.dietaryPreference)) {
        res.status(400).json({ error: 'Invalid dietary preference.' });
        return;
      }
      patch.dietary_preference = updates.dietaryPreference;
    }
    if (updates.skills !== undefined) {
      if (!Array.isArray(updates.skills)) {
        res.status(400).json({ error: 'Skills must be an array of strings.' });
        return;
      }
      patch.skills = updates.skills
        .filter((s: unknown): s is string => typeof s === 'string')
        .map((s: string) => s.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 20);
    }

    if (Object.keys(patch).length > 0) {
      await sbUpdate('users', `user_id=eq.${user.user_id}`, patch);
      const memberPatch: Record<string, unknown> = {};
      if (typeof updates.name === 'string' && updates.name.trim()) memberPatch.member_name = updates.name.trim().slice(0, 120);
      if (typeof updates.role === 'string' && updates.role.trim()) memberPatch.member_role = updates.role.trim().slice(0, 120);
      if (typeof updates.phone === 'string') memberPatch.phone = updates.phone.trim().slice(0, 30);
      if (typeof updates.college === 'string') memberPatch.college = updates.college.trim().slice(0, 200);
      if (typeof updates.branch === 'string') memberPatch.branch = updates.branch.trim().slice(0, 120);
      if (Object.keys(memberPatch).length > 0) {
        await sbUpdate('team_members', `user_id=eq.${user.user_id}`, memberPatch);
      }
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('participant');
    res.json({ participant: pub.participant, team: pub.team });
  })
);

// ============================================================================
// AVATAR UPLOAD / STREAMING VIA SUPABASE STORAGE
// ============================================================================

const avatarRawParser = express.raw({
  type: '*/*',
  limit: MAX_AVATAR_BYTES + 1024,
});

async function saveAvatarForUser(
  user: DbUserRow,
  body: Buffer
): Promise<{ error?: { status: number; message: string } }> {
  if (!Buffer.isBuffer(body) || body.length === 0) {
    return { error: { status: 400, message: 'No image payload received.' } };
  }
  if (body.length > MAX_AVATAR_BYTES) {
    return { error: { status: 413, message: 'Image exceeds maximum allowed size of 5 MB.' } };
  }
  const detected = detectImageFormat(body);
  if (!detected) {
    return {
      error: {
        status: 400,
        message: 'Invalid or unsupported image content. Only valid JPG, PNG, or WEBP images are accepted.',
      },
    };
  }

  const code = participantCodeOf(user).replace(/[^a-zA-Z0-9_-]/g, '');
  const randomSuffix = crypto.randomBytes(12).toString('hex');
  const storagePath = `${user.role}/${code}-${randomSuffix}.${detected.ext}`;

  await uploadAvatarObject(storagePath, body, detected.mimeType);
  if (user.avatar_storage_path && user.avatar_storage_path !== storagePath) {
    await deleteAvatarObject(user.avatar_storage_path).catch(() => {});
  }

  await sbUpdate('users', `user_id=eq.${user.user_id}`, {
    avatar_storage_path: storagePath,
    avatar_mime_type: detected.mimeType,
    avatar_updated_at: new Date().toISOString(),
    has_custom_avatar: true,
  });
  return {};
}

app.post(
  ['/api/profile/avatar', '/api/participants/:participantId/avatar'],
  avatarRawParser,
  asyncHandler(async (req, res) => {
    const rateCheck = uploadLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many upload attempts. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }
    uploadLimiter.recordFailure(req);

    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    const targetId = paramStr(req.params.participantId);
    if (targetId && targetId !== participantCodeOf(user)) {
      res.status(403).json({ error: "Forbidden: cannot modify another participant's photograph." });
      return;
    }

    const result = await saveAvatarForUser(user, req.body);
    if (result.error) {
      res.status(result.error.status).json({ error: result.error.message });
      return;
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('avatar');
    res.status(200).json({ participant: pub.participant, team: pub.team });
  })
);

app.delete(
  ['/api/profile/avatar', '/api/participants/:participantId/avatar'],
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    const targetId = paramStr(req.params.participantId);
    if (targetId && targetId !== participantCodeOf(user)) {
      res.status(403).json({ error: "Forbidden: cannot delete another participant's photograph." });
      return;
    }

    if (user.avatar_storage_path) {
      await deleteAvatarObject(user.avatar_storage_path).catch(() => {});
    }
    await sbUpdate('users', `user_id=eq.${user.user_id}`, {
      avatar_storage_path: null,
      avatar_mime_type: null,
      avatar_updated_at: null,
      has_custom_avatar: false,
    });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('avatar');
    res.json({ participant: pub.participant, team: pub.team });
  })
);

app.get(
  '/api/avatars/:participantId',
  asyncHandler(async (req, res) => {
    const requestedCode = paramStr(req.params.participantId);
    const [adminAuth, vSess, pSess] = await Promise.all([
      isAdminRequest(req),
      getSessionFromCookie(req, 'volunteer'),
      getSessionFromCookie(req, 'participant'),
    ]);

    if (!adminAuth && !vSess && !pSess) {
      res.status(401).json({ error: 'Authentication required to view participant photographs.' });
      return;
    }

    const targetUser = await sbSelectSingle<DbUserRow>(
      'users',
      `participant_code=eq.${encodeURIComponent(requestedCode)}&select=*`
    );
    if (!targetUser || !targetUser.avatar_storage_path) {
      res.status(404).json({ error: 'No custom photograph uploaded for this participant.' });
      return;
    }

    const isVolunteerSelf = Boolean(vSess?.userId && targetUser.user_id === vSess.userId);
    let isParticipantSelfOrTeammate = false;
    if (pSess?.userId) {
      if (targetUser.user_id === pSess.userId) {
        isParticipantSelfOrTeammate = true;
      } else {
        const myMembership = await sbSelectSingle<DbTeamMemberRow>(
          'team_members',
          `user_id=eq.${pSess.userId}&select=team_id`
        );
        if (myMembership) {
          const targetMembership = await sbSelectSingle<DbTeamMemberRow>(
            'team_members',
            `team_id=eq.${myMembership.team_id}&user_id=eq.${targetUser.user_id}&select=team_member_id`
          );
          isParticipantSelfOrTeammate = Boolean(targetMembership);
        }
      }
    }

    if (!adminAuth && !isVolunteerSelf && !isParticipantSelfOrTeammate) {
      res.status(403).json({ error: 'Forbidden: participant is outside your registered team.' });
      return;
    }

    const fileObj = await downloadAvatarObject(targetUser.avatar_storage_path);
    if (!fileObj) {
      res.status(404).json({ error: 'Stored photograph not found.' });
      return;
    }

    res.setHeader('Content-Type', targetUser.avatar_mime_type || fileObj.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.send(fileObj.buffer);
  })
);

// ============================================================================
// PARTICIPANT TEAM, PAYMENT, SCHEDULE, FOOD, ANNOUNCEMENTS & SUPPORT
// ============================================================================

app.patch(
  '/api/team',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const memberRec = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${user.user_id}&select=*`
    );
    if (!memberRec) {
      res.status(404).json({ error: 'Team record not found.' });
      return;
    }
    if (!memberRec.is_leader) {
      res.status(403).json({ error: 'Only the team leader can update team specifications.' });
      return;
    }

    const { name, domain, projectName, projectSummary, repoUrl } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof name === 'string' && name.trim()) patch.team_name = name.trim().toUpperCase().slice(0, 150);
    if (typeof domain === 'string' && domain.trim()) patch.domain_theme = domain.trim().toUpperCase().slice(0, 150);
    if (typeof projectName === 'string' && projectName.trim()) {
      patch.project_name = projectName.trim().toUpperCase().slice(0, 200);
    }
    if (typeof projectSummary === 'string') patch.project_summary = projectSummary.trim().slice(0, 1000);
    if (repoUrl !== undefined) {
      const cleanRepo = sanitizeHttpUrl(repoUrl);
      if (cleanRepo === null) {
        res.status(400).json({ error: 'Repository URL must be a valid http(s) URL.' });
        return;
      }
      patch.repo_url = cleanRepo;
    }

    if (Object.keys(patch).length > 0) {
      await sbUpdate('teams', `team_id=eq.${memberRec.team_id}`, patch);
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('team');
    res.json({ team: pub.team });
  })
);

app.post(
  '/api/team/members',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const myMembership = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${user.user_id}&select=*`
    );
    if (!myMembership) {
      res.status(404).json({ error: 'Team record not found.' });
      return;
    }
    if (!myMembership.is_leader) {
      res.status(403).json({ error: 'Only the team leader can invite or add team members.' });
      return;
    }

    const team = await sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${myMembership.team_id}&select=*`);
    const existingMembers = await sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${myMembership.team_id}&select=team_member_id`
    );
    if (!team || existingMembers.length >= (team.max_members || 4)) {
      res.status(400).json({ error: 'Maximum team capacity (4) reached.' });
      return;
    }

    const { name, role, email } = req.body ?? {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Valid name and email are required.' });
      return;
    }

    const memberCode = `HU27-P-${crypto.randomInt(1000, 9999)}`;
    await sbInsert('team_members', {
      team_id: team.team_id,
      invited_email: cleanEmail,
      invite_status: 'pending',
      member_code: memberCode,
      member_name: String(name).trim().slice(0, 120),
      member_role: String(role || 'Core Developer').trim().slice(0, 120),
      college: user.college_name || '',
      branch: user.branch || 'Engineering & Technology',
      is_leader: false,
    });
    await sbUpdate('teams', `team_id=eq.${team.team_id}`, { team_size: existingMembers.length + 1 });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('team');
    res.status(201).json({ team: pub.team });
  })
);

app.post(
  '/api/payment/submit',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const { transactionRef, method, note } = req.body ?? {};
    if (!transactionRef || String(transactionRef).trim().length < 6) {
      res.status(400).json({ error: 'Please enter a valid transaction reference ID (min 6 chars).' });
      return;
    }

    const myMembership = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${user.user_id}&select=*`
    );
    if (!myMembership) {
      res.status(404).json({ error: 'Team record not found.' });
      return;
    }

    const team = await sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${myMembership.team_id}&select=*`);
    if (!team) {
      res.status(404).json({ error: 'Team record not found.' });
      return;
    }

    const ref = String(transactionRef).trim().toUpperCase().slice(0, 100);
    const payCode = `PAY-${crypto.randomInt(200, 9999)}`;

    await sbInsert('payments', {
      payment_code: payCode,
      team_id: team.team_id,
      participant_id: user.user_id,
      payer_name: fullNameOf(user).toUpperCase(),
      member_count: team.team_size || 1,
      amount: 800,
      currency: 'INR',
      upi_or_transaction_id: ref,
      utr_number: ref,
      payment_date: new Date().toISOString(),
      verification_status: 'pending',
      method: String(method || 'UPI Instant Transfer').slice(0, 80),
      note: String(note || 'Submitted for verification by participant.').slice(0, 500),
      verified_by_label: 'Pending Verification',
    });

    await sbUpdate('teams', `team_id=eq.${team.team_id}`, { payment_status: 'Pending' });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('payments');
    res.json({ payment: pub.payment });
  })
);

app.patch(
  '/api/schedule/:id/bookmark',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const scheduleItem = await sbSelectSingle<DbScheduleRow>(
      'event_schedule',
      `schedule_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=*`
    );
    if (!scheduleItem) {
      res.status(404).json({ error: 'Schedule item not found' });
      return;
    }

    const existing = await sbSelectSingle<{ user_id: number; schedule_id: number }>(
      'user_schedule_bookmarks',
      `user_id=eq.${user.user_id}&schedule_id=eq.${scheduleItem.id}&select=*`
    );
    if (existing) {
      await sbDelete(
        'user_schedule_bookmarks',
        `user_id=eq.${user.user_id}&schedule_id=eq.${scheduleItem.id}`
      );
    } else {
      await sbInsert('user_schedule_bookmarks', {
        user_id: user.user_id,
        schedule_id: scheduleItem.id,
      });
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ schedule: pub.schedule });
  })
);

app.patch(
  '/api/food/:id/confirm',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const slot = await sbSelectSingle<DbMealSlotRow>(
      'meal_slots',
      `slot_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=*`
    );
    if (!slot) {
      res.status(404).json({ error: 'Food slot not found' });
      return;
    }

    const existing = await sbSelectSingle<{ confirmed: boolean }>(
      'user_meal_preferences',
      `user_id=eq.${user.user_id}&meal_slot_id=eq.${slot.meal_slot_id}&select=*`
    );
    const nextConfirmed = existing ? !existing.confirmed : false;
    await sbInsert(
      'user_meal_preferences',
      {
        user_id: user.user_id,
        meal_slot_id: slot.meal_slot_id,
        confirmed: nextConfirmed,
      },
      { upsert: true, onConflict: 'user_id,meal_slot_id' }
    );

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ foodSchedule: pub.foodSchedule });
  })
);

app.patch(
  '/api/announcements/:id/read',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const ann = await sbSelectSingle<DbAnnouncementRow>(
      'announcements',
      `ann_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=*`
    );
    if (!ann) {
      res.status(404).json({ error: 'Announcement not found' });
      return;
    }

    await sbInsert(
      'user_announcement_reads',
      { user_id: user.user_id, announcement_id: ann.id },
      { upsert: true, onConflict: 'user_id,announcement_id' }
    );

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ announcements: pub.announcements });
  })
);

app.post(
  '/api/announcements/read-all',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const allAnn = await sbSelect<DbAnnouncementRow>('announcements', 'select=id');
    if (allAnn.length > 0) {
      await sbInsert(
        'user_announcement_reads',
        allAnn.map((a) => ({ user_id: user.user_id, announcement_id: a.id })),
        { upsert: true, onConflict: 'user_id,announcement_id' }
      );
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ announcements: pub.announcements });
  })
);

app.post(
  '/api/contact',
  asyncHandler(async (req, res) => {
    const rateCheck = supportLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many submissions. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }
    supportLimiter.recordFailure(req);

    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const { subject, category, message } = req.body ?? {};
    if (!subject || !message) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }

    const myMembership = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${user.user_id}&select=team_id`
    );
    const team = myMembership
      ? await sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${myMembership.team_id}&select=team_name`)
      : null;

    const ticketCode = `SUP-${crypto.randomInt(400, 9999)}`;
    const nowLabel = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
    const [created] = await sbInsert<DbContactMessageRow>('contact_messages', {
      ticket_code: ticketCode,
      user_id: user.user_id,
      participant_code: participantCodeOf(user),
      sender_name: fullNameOf(user).toUpperCase(),
      team_name: team?.team_name ?? 'TEAM',
      subject: String(subject).trim().slice(0, 200),
      category: String(category || 'General').slice(0, 60),
      message: String(message).trim().slice(0, 2000),
      status: 'Open',
      is_read: false,
      created_at_label: nowLabel,
    });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('contacts');
    res.status(201).json({
      contactTickets: pub.contactTickets,
      created: {
        id: created.ticket_code,
        subject: created.subject,
        category: created.category,
        message: created.message,
        status: created.status,
        createdAt: created.created_at_label || created.created_at,
        senderName: created.sender_name ?? undefined,
        participantId: created.participant_code ?? undefined,
        teamName: created.team_name ?? undefined,
        read: created.is_read,
      },
    });
  })
);

app.post(
  '/api/requests',
  asyncHandler(async (req, res) => {
    const rateCheck = supportLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many submissions. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }
    supportLimiter.recordFailure(req);

    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const { category, message } = req.body ?? {};
    if (!message || String(message).trim().length < 5) {
      res.status(400).json({ error: 'Please describe your request (minimum 5 characters).' });
      return;
    }

    const myMembership = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${user.user_id}&select=team_id`
    );
    const team = myMembership
      ? await sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${myMembership.team_id}&select=team_id,team_name`)
      : null;

    const reqCode = `REQ-${crypto.randomInt(300, 9999)}`;
    const nowLabel = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
    const [created] = await sbInsert<DbParticipantRequestRow>('participant_requests', {
      request_code: reqCode,
      user_id: user.user_id,
      participant_code: participantCodeOf(user),
      participant_name: fullNameOf(user).toUpperCase(),
      team_id: team?.team_id ?? null,
      team_name: team?.team_name ?? 'TEAM',
      category: String(category || 'General Request').slice(0, 80),
      message: String(message).trim().slice(0, 2000),
      status: 'New',
      submitted_at_label: nowLabel,
    });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    broadcastSync('requests');
    res.status(201).json({
      participantRequests: pub.participantRequests,
      created: {
        id: created.request_code,
        participantId: created.participant_code,
        participantName: created.participant_name,
        teamId: created.team_id ? `TEAM-${created.team_id}` : 'TEAM',
        teamName: created.team_name,
        category: created.category,
        message: created.message,
        submittedAt: created.submitted_at_label || created.created_at,
        status: created.status,
      },
    });
  })
);

// ============================================================================
// VOLUNTEER (HACKCREW) AUTHENTICATION & PROTECTED ROUTES
// ============================================================================

app.post(
  '/api/volunteer/login',
  asyncHandler(async (req, res) => {
    const rateCheck = volunteerLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({
        error: `Too many login attempts. Retry in ${rateCheck.retryAfterSec}s.`,
      });
      return;
    }

    await bootstrapSupabaseStore();
    const { email, username, password } = req.body ?? {};
    const identifier = email ?? username;
    if (!identifier || !password) {
      res.status(400).json({ error: 'Volunteer email address and password are required.' });
      return;
    }

    const normalized = String(identifier).trim().toLowerCase();
    const allMatches = await sbSelect<DbUserRow>('users', 'select=*');
    const volunteer = allMatches.find(
      (v) =>
        v.role === 'volunteer' &&
        (v.email.toLowerCase() === normalized || (v.username || '').toLowerCase() === normalized)
    );

    if (!volunteer) {
      const otherRoleAccount = allMatches.find(
        (a) =>
          a.role !== 'volunteer' &&
          (a.email.toLowerCase() === normalized ||
            (a.username || '').toLowerCase() === normalized ||
            (a.participant_code || '').toLowerCase() === normalized)
      );
      if (
        otherRoleAccount?.password_hash &&
        verifyPasswordArgon2id(String(password), otherRoleAccount.password_hash)
      ) {
        const portalPath = otherRoleAccount.role === 'admin' ? '/admin/login' : '/participant/login';
        const roleLabel = otherRoleAccount.role === 'admin' ? 'Administrator' : 'Participant';
        res.status(403).json({
          error: `This is a ${roleLabel} account. Please sign in at ${portalPath}.`,
        });
        return;
      }
    }

    if (
      !volunteer ||
      !volunteer.password_hash ||
      !verifyPasswordArgon2id(String(password), volunteer.password_hash)
    ) {
      volunteerLoginLimiter.recordFailure(req);
      await logAuthAttempt(volunteer?.user_id ?? null, normalized, 'login_failed', req);
      res.status(401).json({ error: 'Unauthorized volunteer email or invalid password.' });
      return;
    }

    if (!volunteer.active) {
      res.status(403).json({ error: 'Your HACKCREW volunteer account has been deactivated by an administrator.' });
      return;
    }

    volunteerLoginLimiter.reset(req);
    await sbUpdate('users', `user_id=eq.${volunteer.user_id}`, {
      last_login_at: new Date().toISOString(),
    });
    await createRoleSession(res, 'volunteer', participantCodeOf(volunteer), volunteer.user_id);
    await logAuthAttempt(volunteer.user_id, normalized, 'success', req);

    res.json({
      authenticated: true,
      dashboard: await buildVolunteerDashboardPayload(volunteer.user_id),
    });
  })
);

app.post(
  '/api/volunteer/logout',
  asyncHandler(async (req, res) => {
    await Promise.all([
      clearRoleSession(req, res, 'volunteer'),
      clearRoleSession(req, res, 'gateway'),
    ]);
    res.json({ authenticated: false });
  })
);

app.get(
  '/api/volunteer/dashboard',
  asyncHandler(async (req, res) => {
    await bootstrapSupabaseStore();
    const volunteer = await requireVolunteerAuth(req, res);
    if (!volunteer) return;
    const payload = await buildVolunteerDashboardPayload(volunteer.user_id);
    if (!payload) {
      res.status(403).json({ error: 'Volunteer access denied.' });
      return;
    }
    res.json(payload);
  })
);

app.patch(
  '/api/volunteer/profile',
  asyncHandler(async (req, res) => {
    const volunteer = await requireVolunteerAuth(req, res);
    if (!volunteer) return;

    const body = req.body ?? {};
    if (
      body.role !== undefined ||
      body.active !== undefined ||
      body.responsibilities !== undefined ||
      body.permissions !== undefined
    ) {
      res.status(403).json({ error: 'Forbidden: volunteers cannot modify their role or permissions.' });
      return;
    }

    const patch: Record<string, unknown> = {};
    if (typeof body.name === 'string' && body.name.trim()) {
      const { firstName, lastName } = splitFullName(body.name.trim().toUpperCase());
      patch.first_name = firstName;
      patch.last_name = lastName;
    }
    if (typeof body.email === 'string' && body.email.trim()) {
      const nextEmail = body.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (nextEmail !== volunteer.email.toLowerCase()) {
        const collision = await sbSelectSingle<DbUserRow>(
          'users',
          `email=eq.${encodeURIComponent(nextEmail)}&select=user_id`
        );
        if (collision) {
          res.status(409).json({ error: 'That email is already registered to another account.' });
          return;
        }
      }
      patch.email = nextEmail;
    }
    if (typeof body.phone === 'string' && body.phone.trim()) {
      patch.contact_number = body.phone.trim().slice(0, 30);
    }
    if (typeof body.bio === 'string') {
      patch.bio = body.bio.trim().slice(0, 500);
    }

    const [updated] =
      Object.keys(patch).length > 0
        ? await sbUpdate<DbUserRow>('users', `user_id=eq.${volunteer.user_id}`, patch)
        : [volunteer];

    broadcastSync('volunteer');
    res.json({ volunteer: sanitizeVolunteer(updated) });
  })
);

app.post(
  '/api/volunteer/avatar',
  avatarRawParser,
  asyncHandler(async (req, res) => {
    const rateCheck = uploadLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many upload attempts. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }
    uploadLimiter.recordFailure(req);

    const volunteer = await requireVolunteerAuth(req, res);
    if (!volunteer) return;

    const result = await saveAvatarForUser(volunteer, req.body);
    if (result.error) {
      res.status(result.error.status).json({ error: result.error.message });
      return;
    }

    const updated = (await sbSelectSingle<DbUserRow>(
      'users',
      `user_id=eq.${volunteer.user_id}&select=*`
    ))!;
    broadcastSync('volunteer');
    res.json({ volunteer: sanitizeVolunteer(updated) });
  })
);

app.delete(
  '/api/volunteer/avatar',
  asyncHandler(async (req, res) => {
    const volunteer = await requireVolunteerAuth(req, res);
    if (!volunteer) return;

    if (volunteer.avatar_storage_path) {
      await deleteAvatarObject(volunteer.avatar_storage_path).catch(() => {});
    }
    const [updated] = await sbUpdate<DbUserRow>('users', `user_id=eq.${volunteer.user_id}`, {
      avatar_storage_path: null,
      avatar_mime_type: null,
      avatar_updated_at: null,
      has_custom_avatar: false,
    });
    broadcastSync('volunteer');
    res.json({ volunteer: sanitizeVolunteer(updated) });
  })
);

// ============================================================================
// ADMINISTRATOR AUTHENTICATION & PROTECTED MANAGEMENT ROUTES
// ============================================================================

app.post(
  '/api/admin/login',
  asyncHandler(async (req, res) => {
    const rateCheck = adminLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({
        error: `Too many failed admin login attempts. Locked for ${rateCheck.retryAfterSec}s.`,
      });
      return;
    }

    await bootstrapSupabaseStore();
    const { username, password } = req.body ?? {};
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const cleanUser = String(username).trim();
    const normalizedUser = cleanUser.toLowerCase();
    const admins = await sbSelect<DbUserRow>('users', 'role=eq.admin&select=*');
    const admin =
      admins.find(
        (a) =>
          (a.username || '').toLowerCase() === normalizedUser ||
          a.email.toLowerCase() === normalizedUser
      ) ?? null;

    if (!admin || !admin.password_hash || !verifyPasswordArgon2id(String(password), admin.password_hash)) {
      adminLoginLimiter.recordFailure(req);
      await logAuthAttempt(admin?.user_id ?? null, cleanUser, 'login_failed', req);
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    adminLoginLimiter.reset(req);
    const [updated] = await sbUpdate<DbUserRow>('users', `user_id=eq.${admin.user_id}`, {
      last_login_at: new Date().toISOString(),
    });
    await createRoleSession(res, 'admin', admin.username || 'admin', admin.user_id);
    await logAuthAttempt(admin.user_id, cleanUser, 'success', req);

    res.json({
      authenticated: true,
      mustChangePassword: Boolean(updated.must_change_password),
      admin: sanitizeAdmin(updated),
    });
  })
);

app.post(
  '/api/admin/logout',
  asyncHandler(async (req, res) => {
    await Promise.all([
      clearRoleSession(req, res, 'admin'),
      clearRoleSession(req, res, 'gateway'),
    ]);
    res.json({ authenticated: false });
  })
);

app.get(
  '/api/admin/me',
  asyncHandler(async (req, res) => {
    await bootstrapSupabaseStore();
    const session = await getSessionFromCookie(req, 'admin');
    if (!session?.userId) {
      res.status(401).json({ authenticated: false });
      return;
    }
    const admin = await sbSelectSingle<DbUserRow>(
      'users',
      `user_id=eq.${session.userId}&role=eq.admin&select=*`
    );
    if (!admin) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      mustChangePassword: Boolean(admin.must_change_password),
      admin: sanitizeAdmin(admin),
    });
  })
);

app.post(
  '/api/admin/change-password',
  asyncHandler(async (req, res) => {
    const rateCheck = passwordChangeLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many password attempts. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }

    const admin = await requireAdminAuth(req, res, false);
    if (!admin) return;

    const { currentPassword, newPassword } = req.body ?? {};
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required.' });
      return;
    }

    if (!admin.password_hash || !verifyPasswordArgon2id(String(currentPassword), admin.password_hash)) {
      passwordChangeLimiter.recordFailure(req);
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextPass = String(newPassword);
    if (nextPass.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    if (verifyPasswordArgon2id(nextPass, admin.password_hash)) {
      res.status(400).json({ error: 'New password must be different from the current initial password.' });
      return;
    }

    passwordChangeLimiter.reset(req);
    const [updated] = await sbUpdate<DbUserRow>('users', `user_id=eq.${admin.user_id}`, {
      password_hash: hashPasswordArgon2id(nextPass),
      must_change_password: false,
    });

    res.json({
      ok: true,
      mustChangePassword: false,
      admin: sanitizeAdmin(updated),
    });
  })
);

app.get(
  '/api/admin/dashboard',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;
    res.json(await buildAdminDashboardPayload());
  })
);

app.patch(
  '/api/admin/profile',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const { name, email, phone } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof name === 'string' && name.trim()) {
      const { firstName, lastName } = splitFullName(name.trim().toUpperCase());
      patch.first_name = firstName;
      patch.last_name = lastName;
    }
    if (typeof email === 'string' && email.trim()) patch.email = email.trim();
    if (typeof phone === 'string' && phone.trim()) patch.contact_number = phone.trim();

    const [updated] =
      Object.keys(patch).length > 0
        ? await sbUpdate<DbUserRow>('users', `user_id=eq.${admin.user_id}`, patch)
        : [admin];

    res.json({ admin: sanitizeAdmin(updated) });
  })
);

// ---------------- CENTRALIZED SHARED TIMER CONTROL (ADMIN ONLY) ----------------

async function appendTimerAudit(
  adminUsername: string,
  action: 'Started' | 'Stopped' | 'Resumed' | 'Reset' | 'Duration Changed',
  detail: string
): Promise<void> {
  await sbInsert('timer_audit_logs', {
    audit_code: `TMR-${crypto.randomInt(100, 999)}`,
    action,
    admin_username: adminUsername,
    detail,
  });
}

app.post(
  '/api/admin/timer/start',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const live = await getLiveEventTimer();
    if (live.status === 'running') {
      res.json({ eventTimer: live });
      return;
    }

    const nowIso = new Date().toISOString();
    const startRem = live.remainingSeconds > 0 ? live.remainingSeconds : live.durationSeconds;
    await sbUpdate<DbEventTimerRow>('event_timer', 'id=eq.1', {
      remaining_seconds_at_update: startRem,
      remaining_seconds: startRem,
      status: 'running',
      started_at: live.startedAt ?? nowIso,
      last_updated_at: nowIso,
      updated_by: admin.username || 'admin',
    });
    await appendTimerAudit(
      admin.username || 'admin',
      'Started',
      `Timer started with ${Math.floor(startRem / 3600)}h remaining.`
    );

    const snap = await getLiveEventTimer();
    await broadcastTimer();
    res.json({ eventTimer: snap });
  })
);

app.post(
  '/api/admin/timer/stop',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const live = await getLiveEventTimer();
    const nowIso = new Date().toISOString();
    await sbUpdate<DbEventTimerRow>('event_timer', 'id=eq.1', {
      remaining_seconds_at_update: live.remainingSeconds,
      remaining_seconds: live.remainingSeconds,
      status: 'paused',
      last_updated_at: nowIso,
      updated_by: admin.username || 'admin',
    });
    await appendTimerAudit(
      admin.username || 'admin',
      'Stopped',
      `Timer paused at ${live.remainingSeconds}s remaining.`
    );

    const snap = await getLiveEventTimer();
    await broadcastTimer();
    res.json({ eventTimer: snap });
  })
);

app.post(
  '/api/admin/timer/resume',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const live = await getLiveEventTimer();
    if (live.remainingSecondsAtUpdate <= 0) {
      res.status(400).json({ error: 'Timer has 0 seconds remaining. Reset or change duration first.' });
      return;
    }

    const nowIso = new Date().toISOString();
    await sbUpdate<DbEventTimerRow>('event_timer', 'id=eq.1', {
      status: 'running',
      started_at: live.startedAt ?? nowIso,
      last_updated_at: nowIso,
      updated_by: admin.username || 'admin',
    });
    await appendTimerAudit(
      admin.username || 'admin',
      'Resumed',
      `Timer resumed from ${live.remainingSecondsAtUpdate}s remaining.`
    );

    const snap = await getLiveEventTimer();
    await broadcastTimer();
    res.json({ eventTimer: snap });
  })
);

app.post(
  '/api/admin/timer/reset',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const live = await getLiveEventTimer();
    const nowIso = new Date().toISOString();
    await sbUpdate<DbEventTimerRow>('event_timer', 'id=eq.1', {
      remaining_seconds_at_update: live.durationSeconds,
      remaining_seconds: live.durationSeconds,
      status: 'idle',
      started_at: null,
      last_updated_at: nowIso,
      updated_by: admin.username || 'admin',
    });
    await appendTimerAudit(
      admin.username || 'admin',
      'Reset',
      `Timer reset to configured duration (${(live.durationSeconds / 3600).toFixed(2)} hours).`
    );

    const snap = await getLiveEventTimer();
    await broadcastTimer();
    res.json({ eventTimer: snap });
  })
);

app.post(
  '/api/admin/timer/duration',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const { durationSeconds, hours, minutes } = req.body ?? {};
    let nextSeconds = Number(durationSeconds);
    if (!Number.isFinite(nextSeconds) || nextSeconds <= 0) {
      const h = Number(hours ?? 0);
      const m = Number(minutes ?? 0);
      nextSeconds = Math.round(h * 3600 + m * 60);
    }

    if (!Number.isFinite(nextSeconds) || nextSeconds < 60 || nextSeconds > 360 * 3600) {
      res.status(400).json({ error: 'Duration must be between 1 minute and 360 hours.' });
      return;
    }

    const nowIso = new Date().toISOString();
    await sbUpdate<DbEventTimerRow>('event_timer', 'id=eq.1', {
      duration_seconds: nextSeconds,
      remaining_seconds_at_update: nextSeconds,
      remaining_seconds: nextSeconds,
      status: 'idle',
      started_at: null,
      last_updated_at: nowIso,
      updated_by: admin.username || 'admin',
    });
    await appendTimerAudit(
      admin.username || 'admin',
      'Duration Changed',
      `Duration set to ${Math.floor(nextSeconds / 3600)}h ${Math.floor((nextSeconds % 3600) / 60)}m.`
    );

    const snap = await getLiveEventTimer();
    await broadcastTimer();
    res.json({ eventTimer: snap });
  })
);

// ---------------- ADMIN TEAM & PARTICIPANT MANAGEMENT ----------------

async function resolveTeamByParam(idParam: string): Promise<DbTeamRow | null> {
  const numMatch = idParam.match(/^(?:TEAM-)?(\d+)$/i);
  if (numMatch) {
    const byId = await sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${numMatch[1]}&select=*`);
    if (byId) return byId;
  }
  return sbSelectSingle<DbTeamRow>('teams', `team_code=eq.${encodeURIComponent(idParam)}&select=*`);
}

app.patch(
  '/api/admin/teams/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const team = await resolveTeamByParam(paramStr(req.params.id));
    if (!team) {
      res.status(404).json({ error: 'Team not found.' });
      return;
    }

    const { registrationStatus, tableNumber, mentorAssigned } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    const ticketPatch: Record<string, unknown> = {};

    if (registrationStatus === 'Confirmed' || registrationStatus === 'Pending') {
      patch.registration_status = registrationStatus;
      ticketPatch.registration_status = registrationStatus;
    }
    if (typeof tableNumber === 'string' && tableNumber.trim()) {
      const bay = tableNumber.trim().toUpperCase();
      patch.table_number = bay;
      ticketPatch.seat_zone = bay;
    }
    if (typeof mentorAssigned === 'string' && mentorAssigned.trim()) {
      patch.mentor_assigned = mentorAssigned.trim();
    }

    if (Object.keys(patch).length > 0) {
      await sbUpdate('teams', `team_id=eq.${team.team_id}`, patch);
    }
    if (Object.keys(ticketPatch).length > 0) {
      await sbUpdate('tickets', `team_id=eq.${team.team_id}`, ticketPatch);
    }

    broadcastSync('teams');
    res.json(await buildAdminDashboardPayload());
  })
);

app.patch(
  '/api/admin/participants/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const targetId = paramStr(req.params.id);
    const { status, checkInStatus } = req.body ?? {};

    const user = await sbSelectSingle<DbUserRow>(
      'users',
      `participant_code=eq.${encodeURIComponent(targetId)}&role=eq.participant&select=*`
    );

    if (!user) {
      res.status(404).json({ error: 'Participant not found.' });
      return;
    }

    if (status === 'Confirmed' || status === 'Pending') {
      await sbUpdate('team_members', `user_id=eq.${user.user_id}`, {
        invite_status: status === 'Confirmed' ? 'accepted' : 'pending',
      });
    }

    if (
      checkInStatus === 'Not Checked In' ||
      checkInStatus === 'Pre-Verified' ||
      checkInStatus === 'Checked In'
    ) {
      await sbUpdate('users', `user_id=eq.${user.user_id}`, {
        check_in_status: checkInStatus,
      });
      await sbUpdate('tickets', `user_id=eq.${user.user_id}`, {
        entry_status:
          checkInStatus === 'Checked In'
            ? 'checked_in'
            : checkInStatus === 'Pre-Verified'
            ? 'pre_verified'
            : 'pending',
        checked_in_at: checkInStatus === 'Checked In' ? new Date().toISOString() : null,
      });
    }

    broadcastSync('participants');
    res.json(await buildAdminDashboardPayload());
  })
);

// ---------------- ADMIN PAYMENT HISTORY & VERIFICATION ----------------

app.patch(
  '/api/admin/payments/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const payParam = paramStr(req.params.id);
    let payment = await sbSelectSingle<DbPaymentRow>(
      'payments',
      `payment_code=eq.${encodeURIComponent(payParam)}&select=*`
    );
    if (!payment && /^\d+$/.test(payParam)) {
      payment = await sbSelectSingle<DbPaymentRow>(
        'payments',
        `payment_id=eq.${payParam}&select=*`
      );
    }
    if (!payment) {
      res.status(404).json({ error: 'Payment record not found.' });
      return;
    }

    const { status, evidenceNote } = req.body ?? {};
    const validStatuses = ['Verified', 'Pending', 'Failed', 'Rejected', 'Refunded'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Invalid payment status.' });
      return;
    }
    if (!evidenceNote || String(evidenceNote).trim().length < 5) {
      res.status(400).json({ error: 'Verification evidence/audit note is required (min 5 chars).' });
      return;
    }

    const prevStatus = payment.verification_status;
    const nextDbStatus = mapUiPaymentStatusToDb(status);
    const cleanNote = String(evidenceNote).trim();
    const adminName = admin.username || 'admin';

    await sbUpdate('payments', `payment_id=eq.${payment.payment_id}`, {
      verification_status: nextDbStatus,
      note: cleanNote,
      verified_by_admin_id: admin.user_id,
      verified_by_label: `Admin (${adminName})`,
    });

    await sbUpdate('teams', `team_id=eq.${payment.team_id}`, {
      payment_status: status,
    });

    await sbInsert('payment_audit_logs', {
      audit_code: `PAUD-${crypto.randomInt(100, 9999)}`,
      payment_id: payment.payment_id,
      payment_code: payment.payment_code || `PAY-${payment.payment_id}`,
      previous_status: prevStatus,
      new_status: status,
      admin_username: adminName,
      evidence_note: cleanNote,
    });

    broadcastSync('payments');
    res.json(await buildAdminDashboardPayload());
  })
);

// ---------------- ADMIN EVENT SCHEDULE CRUD ----------------

function mapScheduleRow(s: DbScheduleRow) {
  return {
    id: s.schedule_code,
    day: s.day_label,
    dateLabel: s.date_label,
    time: s.time_label,
    endTime: s.end_time ?? undefined,
    title: s.title,
    description: s.description,
    venue: s.venue,
    category: s.category,
    progress: s.progress,
    bookmarked: false,
  };
}

app.post(
  '/api/admin/schedule',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const { day, dateLabel, time, endTime, title, description, venue, category, progress } = req.body ?? {};
    if (!day || !time || !title || !venue) {
      res.status(400).json({ error: 'Day, start time, title, and venue are required.' });
      return;
    }

    const validCategories = ['Check-In', 'Ceremony', 'Coding', 'Mentoring', 'Judging', 'Break'];
    const validProgress = ['completed', 'upcoming', 'next'];

    await sbInsert('event_schedule', {
      schedule_code: `SCH-${crypto.randomInt(10, 999)}`,
      day_label: String(day).trim().toUpperCase(),
      date_label: String(dateLabel || '19 FEB 2027').trim().toUpperCase(),
      time_label: String(time).trim(),
      end_time: endTime ? String(endTime).trim() : null,
      title: String(title).trim(),
      description: String(description || '').trim(),
      venue: String(venue).trim(),
      category: validCategories.includes(category) ? category : 'Coding',
      progress: validProgress.includes(progress) ? progress : 'upcoming',
      sort_order: 99,
    });

    const all = await sbSelect<DbScheduleRow>('event_schedule', 'select=*&order=sort_order.asc,id.asc');
    broadcastSync('schedule');
    res.status(201).json({ schedule: all.map(mapScheduleRow) });
  })
);

app.patch(
  '/api/admin/schedule/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const existing = await sbSelectSingle<DbScheduleRow>(
      'event_schedule',
      `schedule_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=id`
    );
    if (!existing) {
      res.status(404).json({ error: 'Schedule item not found.' });
      return;
    }

    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof body.day === 'string' && body.day.trim()) patch.day_label = body.day.trim().toUpperCase();
    if (typeof body.dateLabel === 'string' && body.dateLabel.trim()) {
      patch.date_label = body.dateLabel.trim().toUpperCase();
    }
    if (typeof body.time === 'string' && body.time.trim()) patch.time_label = body.time.trim();
    if (body.endTime !== undefined) patch.end_time = body.endTime ? String(body.endTime).trim() : null;
    if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim();
    if (typeof body.description === 'string') patch.description = body.description.trim();
    if (typeof body.venue === 'string' && body.venue.trim()) patch.venue = body.venue.trim();
    if (['Check-In', 'Ceremony', 'Coding', 'Mentoring', 'Judging', 'Break'].includes(body.category)) {
      patch.category = body.category;
    }
    if (['completed', 'upcoming', 'next'].includes(body.progress)) {
      patch.progress = body.progress;
    }

    if (Object.keys(patch).length > 0) {
      await sbUpdate('event_schedule', `id=eq.${existing.id}`, patch);
    }

    const all = await sbSelect<DbScheduleRow>('event_schedule', 'select=*&order=sort_order.asc,id.asc');
    broadcastSync('schedule');
    res.json({ schedule: all.map(mapScheduleRow) });
  })
);

app.delete(
  '/api/admin/schedule/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const deleted = await sbDelete<DbScheduleRow>(
      'event_schedule',
      `schedule_code=eq.${encodeURIComponent(paramStr(req.params.id))}`
    );
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Schedule item not found.' });
      return;
    }

    const all = await sbSelect<DbScheduleRow>('event_schedule', 'select=*&order=sort_order.asc,id.asc');
    broadcastSync('schedule');
    res.json({ schedule: all.map(mapScheduleRow) });
  })
);

// ---------------- ADMIN PARTICIPANT REQUESTS & CONTACT MESSAGES ----------------

app.patch(
  '/api/admin/requests/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const existing = await sbSelectSingle<DbParticipantRequestRow>(
      'participant_requests',
      `request_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=id`
    );
    if (!existing) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }

    const { status, adminNote } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (status === 'New' || status === 'Under Review' || status === 'Resolved' || status === 'Rejected') {
      patch.status = status;
    }
    if (typeof adminNote === 'string') patch.admin_note = adminNote.trim();

    if (Object.keys(patch).length > 0) {
      await sbUpdate('participant_requests', `id=eq.${existing.id}`, patch);
    }

    const dash = await buildAdminDashboardPayload();
    broadcastSync('requests');
    res.json({ requests: dash.requests });
  })
);

app.patch(
  '/api/admin/contacts/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const existing = await sbSelectSingle<DbContactMessageRow>(
      'contact_messages',
      `ticket_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=*`
    );
    if (!existing) {
      res.status(404).json({ error: 'Contact message not found.' });
      return;
    }

    const { read, status, reply } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof read === 'boolean') patch.is_read = read;
    if (status === 'Open' || status === 'Responded' || status === 'Resolved') {
      patch.status = status;
    }
    if (typeof reply === 'string' && reply.trim()) {
      patch.reply = reply.trim();
      patch.is_read = true;
      if (!patch.status && existing.status === 'Open') patch.status = 'Responded';
    }

    if (Object.keys(patch).length > 0) {
      await sbUpdate('contact_messages', `id=eq.${existing.id}`, patch);
    }

    const dash = await buildAdminDashboardPayload();
    broadcastSync('contacts');
    res.json({ contactMessages: dash.contactMessages });
  })
);

// ---------------- ADMIN ANNOUNCEMENTS CRUD ----------------

app.post(
  '/api/admin/announcements',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const { title, message, priority, category } = req.body ?? {};
    if (!title || !message) {
      res.status(400).json({ error: 'Title and message are required.' });
      return;
    }

    await sbInsert('announcements', {
      ann_code: `ANN-${crypto.randomInt(10, 999)}`,
      title: String(title).trim().toUpperCase(),
      message: String(message).trim(),
      author: fullNameOf(admin).toUpperCase(),
      priority: priority === 'critical' || priority === 'update' ? priority : 'normal',
      category: String(category || 'COMMAND').trim().toUpperCase(),
      display_timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    });

    const dash = await buildAdminDashboardPayload();
    broadcastSync('announcements');
    res.status(201).json({ announcements: dash.announcements });
  })
);

app.patch(
  '/api/admin/announcements/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const existing = await sbSelectSingle<DbAnnouncementRow>(
      'announcements',
      `ann_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=id`
    );
    if (!existing) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }

    const { title, message, priority, category } = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (typeof title === 'string' && title.trim()) patch.title = title.trim().toUpperCase();
    if (typeof message === 'string' && message.trim()) patch.message = message.trim();
    if (priority === 'critical' || priority === 'normal' || priority === 'update') patch.priority = priority;
    if (typeof category === 'string' && category.trim()) patch.category = category.trim().toUpperCase();

    if (Object.keys(patch).length > 0) {
      await sbUpdate('announcements', `id=eq.${existing.id}`, patch);
    }

    const dash = await buildAdminDashboardPayload();
    broadcastSync('announcements');
    res.json({ announcements: dash.announcements });
  })
);

app.delete(
  '/api/admin/announcements/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const deleted = await sbDelete<DbAnnouncementRow>(
      'announcements',
      `ann_code=eq.${encodeURIComponent(paramStr(req.params.id))}`
    );
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }

    const dash = await buildAdminDashboardPayload();
    broadcastSync('announcements');
    res.json({ announcements: dash.announcements });
  })
);

// ---------------- ADMIN VOLUNTEER MANAGEMENT ----------------

app.post(
  '/api/admin/volunteers',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const { username, password, name, role, email, phone, responsibilities, shift, zone, userRole } = req.body ?? {};
    if (String(userRole || '').toLowerCase() === 'admin' || String(role || '').trim().toLowerCase() === 'admin') {
      res.status(403).json({ error: 'Only one administrator account is permitted in HACKUTSAV 27.' });
      return;
    }
    if (!username || !password || !name || !role) {
      res.status(400).json({ error: 'Username, initial password, name, and role are required.' });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: 'Volunteer password must be at least 6 characters.' });
      return;
    }

    const uname = String(username).trim().toLowerCase();
    const cleanEmail = String(email || `${uname}@hackcrew.in`).trim().toLowerCase();
    const dup = await sbSelectSingle<DbUserRow>(
      'users',
      `or=(username.eq.${encodeURIComponent(uname)},email.eq.${encodeURIComponent(cleanEmail)})&select=user_id`
    );
    if (dup) {
      res.status(409).json({ error: 'Volunteer username or email already exists.' });
      return;
    }

    const vName = String(name).trim().toUpperCase();
    const { firstName, lastName } = splitFullName(vName);
    const vCode = `HC27-V-${crypto.randomInt(200, 999)}`;

    await sbInsert('users', {
      role: 'volunteer',
      first_name: firstName,
      last_name: lastName,
      email: cleanEmail,
      contact_number: String(phone || '+91 98000 00000').trim(),
      participant_code: vCode,
      username: uname,
      password_hash: hashPasswordArgon2id(String(password)),
      display_role: String(role).trim().toUpperCase(),
      responsibilities: Array.isArray(responsibilities)
        ? responsibilities.map((r) => String(r).trim()).filter(Boolean)
        : String(responsibilities || '')
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
      shift: String(shift || 'SHIFT A (07:30 AM – 07:30 PM IST)').trim(),
      zone: String(zone || 'MAIN INNOVATION ARENA').trim(),
      bio: '',
      active: true,
    });

    const dash = await buildAdminDashboardPayload();
    broadcastSync('volunteers');
    res.status(201).json({ volunteers: dash.volunteers });
  })
);

app.patch(
  '/api/admin/volunteers/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const vol = await sbSelectSingle<DbUserRow>(
      'users',
      `participant_code=eq.${encodeURIComponent(paramStr(req.params.id))}&role=eq.volunteer&select=*`
    );
    if (!vol) {
      res.status(404).json({ error: 'Volunteer not found.' });
      return;
    }

    const { name, role, email, phone, responsibilities, shift, zone, active, action, userRole } = req.body ?? {};
    if (String(userRole || '').toLowerCase() === 'admin' || String(role || '').trim().toLowerCase() === 'admin') {
      res.status(403).json({ error: 'Only one administrator account is permitted. Volunteers cannot be promoted to Admin.' });
      return;
    }

    const patch: Record<string, unknown> = {};
    if (typeof name === 'string' && name.trim()) {
      const { firstName, lastName } = splitFullName(name.trim().toUpperCase());
      patch.first_name = firstName;
      patch.last_name = lastName;
    }
    if (typeof role === 'string' && role.trim()) patch.display_role = role.trim().toUpperCase();
    if (typeof email === 'string' && email.trim()) patch.email = email.trim().toLowerCase();
    if (typeof phone === 'string' && phone.trim()) patch.contact_number = phone.trim();
    if (typeof shift === 'string' && shift.trim()) patch.shift = shift.trim();
    if (typeof zone === 'string' && zone.trim()) patch.zone = zone.trim();

    const targetActive =
      action === 'promote' ? true : action === 'demote' ? false : typeof active === 'boolean' ? active : undefined;

    if (typeof targetActive === 'boolean') {
      patch.active = targetActive;
      if (!targetActive) {
        if (!patch.display_role) {
          patch.display_role = 'DEMOTED VOLUNTEER';
        }
        await sbDelete('user_sessions', `role=eq.volunteer&user_id=eq.${vol.user_id}`).catch(() => {});
      } else if (
        !patch.display_role &&
        (vol.display_role === 'PENDING VOLUNTEER' || vol.display_role === 'DEMOTED VOLUNTEER')
      ) {
        patch.display_role = 'CREW VOLUNTEER';
      }
    }
    if (responsibilities !== undefined) {
      patch.responsibilities = Array.isArray(responsibilities)
        ? responsibilities.map((r) => String(r).trim()).filter(Boolean)
        : String(responsibilities)
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);
    }

    if (Object.keys(patch).length > 0) {
      await sbUpdate('users', `user_id=eq.${vol.user_id}`, patch);
    }

    const dash = await buildAdminDashboardPayload();
    broadcastSync('volunteers');
    res.json({ volunteers: dash.volunteers });
  })
);

// Error handler
app.use(
  (
    err: Error & { type?: string; status?: number; code?: string },
    _req: Request,
    res: Response,
    _next: NextFunction
  ) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      res.status(413).json({ error: 'Payload exceeds maximum allowed size.' });
      return;
    }
    if (err instanceof SupabaseError) {
      const status = err.code === '23505' ? 409 : err.status >= 400 && err.status < 500 ? err.status : 500;
      res.status(status).json({ error: err.message });
      return;
    }
    console.error('[API ERROR]', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
);

app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Serve production build when present (supports SPA routes /, /volunteer, /admin, /admin/login)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

bootstrapSupabaseStore()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`[HACKUTSAV '27 API] Listening on http://localhost:${PORT} (Supabase DB connected)`);
    });
  })
  .catch((err) => {
    console.error('[HACKUTSAV \'27 API] Failed to initialize Supabase connection:', err);
    process.exit(1);
  });
