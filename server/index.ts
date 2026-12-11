import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Response } from 'express';
import {
  AVATARS_DIR,
  computeLiveTimerSnapshot,
  createAvatarSvg,
  readDb,
  sanitizeAdmin,
  sanitizeVolunteer,
  type StoreSchema,
  type StoredParticipantAccount,
  toAdminPayload,
  toParticipantPayloadForAccount,
  toPublicPayload,
  toVolunteerPayload,
  writeDb,
} from './data/store.js';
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
const ADMIN_KEY = process.env.HACKUTSAV_ADMIN_KEY || 'HU27-ADMIN-KEY';
const ADMIN_COOKIE = 'hu_admin_sid';
const VOLUNTEER_COOKIE = 'hu_volunteer_sid';
const PARTICIPANT_COOKIE = 'hu_participant_sid';
const GATEWAY_COOKIE = 'hu_gateway_sid';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

const adminLoginLimiter = createLoginRateLimiter(5, 15 * 60 * 1000);
const volunteerLoginLimiter = createLoginRateLimiter(8, 15 * 60 * 1000);
const participantLoginLimiter = createLoginRateLimiter(10, 15 * 60 * 1000);
const gatewayLoginLimiter = createLoginRateLimiter(10, 15 * 60 * 1000);

// SSE subscribers for real-time timer & data propagation
const sseClients = new Set<Response>();

function broadcastTimer(): void {
  const db = readDb();
  const snapshot = computeLiveTimerSnapshot(db.eventTimer);
  const data = `event: timer\ndata: ${JSON.stringify(snapshot)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(data);
    } catch {
      sseClients.delete(client);
    }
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

function removeAvatarFile(filename: string | undefined): void {
  if (!filename) return;
  const safeName = path.basename(filename);
  const fullPath = path.join(AVATARS_DIR, safeName);
  if (fullPath.startsWith(AVATARS_DIR) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore cleanup error
    }
  }
}

function cookieNameForRole(role: 'admin' | 'volunteer' | 'participant' | 'gateway'): string {
  if (role === 'admin') return ADMIN_COOKIE;
  if (role === 'volunteer') return VOLUNTEER_COOKIE;
  if (role === 'gateway') return GATEWAY_COOKIE;
  return PARTICIPANT_COOKIE;
}

function getSessionFromCookie(
  db: StoreSchema,
  req: express.Request,
  role: 'admin' | 'volunteer' | 'participant' | 'gateway'
): string | null {
  const cookies = parseCookies(req);
  const cookieName = cookieNameForRole(role);
  const raw = cookies[cookieName];
  if (!raw) return null;
  const hash = hashSessionToken(raw);
  const now = Date.now();
  const match = db.sessions.find((s) => s.role === role && s.tokenHash === hash && s.expiresAt > now);
  return match ? match.subjectId : null;
}

function createRoleSession(
  db: StoreSchema,
  res: express.Response,
  role: 'admin' | 'volunteer' | 'participant' | 'gateway',
  subjectId: string
): void {
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => s.expiresAt > now);
  const rawToken = generateSessionToken();
  db.sessions.push({
    tokenHash: hashSessionToken(rawToken),
    role,
    subjectId,
    expiresAt: now + SESSION_TTL_MS,
  });
  setHttpOnlyCookie(res, cookieNameForRole(role), rawToken);
}

function clearRoleSession(
  db: StoreSchema,
  req: express.Request,
  res: express.Response,
  role: 'admin' | 'volunteer' | 'participant' | 'gateway'
): void {
  const cookies = parseCookies(req);
  const cookieName = cookieNameForRole(role);
  const raw = cookies[cookieName];
  if (raw) {
    const hash = hashSessionToken(raw);
    db.sessions = db.sessions.filter((s) => s.tokenHash !== hash);
  }
  clearHttpOnlyCookie(res, cookieName);
}

function requireParticipantAuth(
  req: express.Request,
  res: express.Response
): { db: StoreSchema; account: StoredParticipantAccount } | null {
  const db = readDb();
  const participantId = getSessionFromCookie(db, req, 'participant');
  if (!participantId) {
    res.status(401).json({ error: 'Participant authentication required.' });
    return null;
  }
  const account = db.participantAccounts.find((a) => a.id === participantId);
  if (!account) {
    res.status(401).json({ error: 'Participant session invalid or expired.' });
    return null;
  }
  return { db, account };
}

function isAdminRequest(req: express.Request, db: StoreSchema): boolean {
  const header = req.header('x-admin-key');
  if (header && header === ADMIN_KEY) return true;
  return Boolean(getSessionFromCookie(db, req, 'admin'));
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  requirePasswordChanged = true
): StoreSchema | null {
  const db = readDb();
  const adminSubject = getSessionFromCookie(db, req, 'admin');
  if (!adminSubject) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return null;
  }
  if (requirePasswordChanged && db.adminAccount.mustChangePassword) {
    res.status(403).json({
      error: 'Initial password change required before accessing administrator modules.',
      code: 'PASSWORD_CHANGE_REQUIRED',
    });
    return null;
  }
  return db;
}

function requireVolunteerAuth(
  req: express.Request,
  res: express.Response
): { db: StoreSchema; volunteerId: string } | null {
  const db = readDb();
  const volunteerId = getSessionFromCookie(db, req, 'volunteer');
  if (!volunteerId) {
    res.status(401).json({ error: 'Volunteer authentication required.' });
    return null;
  }
  const volunteer = db.volunteers.find((v) => v.id === volunteerId);
  if (!volunteer || !volunteer.active) {
    res.status(403).json({ error: 'Volunteer account is inactive or unauthorized.' });
    return null;
  }
  return { db, volunteerId };
}

// ============================================================================
// HEALTH, REAL-TIME EVENTS & SHARED READ-ONLY TIMER
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'hackutsav-27-api', timestamp: new Date().toISOString() });
});

app.get('/api/events', (req, res) => {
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

app.get('/api/timer', (_req, res) => {
  const db = readDb();
  res.json(computeLiveTimerSnapshot(db.eventTimer));
});

app.get('/api/session', (req, res) => {
  const db = readDb();
  const gatewayId = getSessionFromCookie(db, req, 'gateway');
  const participantId = getSessionFromCookie(db, req, 'participant');
  const volunteerId = getSessionFromCookie(db, req, 'volunteer');
  const adminId = getSessionFromCookie(db, req, 'admin');
  const activeVolunteer = volunteerId ? db.volunteers.find((v) => v.id === volunteerId && v.active) : null;

  res.json({
    gateway: Boolean(gatewayId && db.gatewayAccounts.some((a) => a.id === gatewayId)),
    participant: Boolean(participantId && db.participantAccounts.some((a) => a.id === participantId)),
    volunteer: Boolean(activeVolunteer),
    admin: Boolean(adminId),
    adminMustChangePassword: Boolean(adminId && db.adminAccount.mustChangePassword),
  });
});

// ============================================================================
// PORTAL ENTRY GATEWAY AUTHENTICATION (ISOLATED FROM ROLE PORTALS)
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
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : undefined,
  };
}

app.get('/api/gateway/config', (_req, res) => {
  const googleClientId = resolveGoogleClientId();
  res.json({
    googleClientId,
    googleEnabled: Boolean(googleClientId),
  });
});

app.get('/api/gateway/session', (req, res) => {
  const db = readDb();
  const gatewayId = getSessionFromCookie(db, req, 'gateway');
  if (!gatewayId) {
    res.json({ authenticated: false, account: null });
    return;
  }
  const account = db.gatewayAccounts.find((a) => a.id === gatewayId);
  if (!account) {
    res.json({ authenticated: false, account: null });
    return;
  }
  res.json({
    authenticated: true,
    account: {
      id: account.id,
      email: account.email,
      name: account.name,
      provider: account.provider ?? 'local',
    },
  });
});

app.post('/api/gateway/signup', (req, res) => {
  const rateCheck = gatewayLoginLimiter.check(req);
  if (!rateCheck.allowed) {
    res.status(429).json({ error: `Too many requests. Retry in ${rateCheck.retryAfterSec}s.` });
    return;
  }

  const db = readDb();
  const { email, password, acceptedTerms } = req.body ?? {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');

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
  if (db.gatewayAccounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const gatewayId = `GW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const newAccount = {
    id: gatewayId,
    email: cleanEmail,
    provider: 'local' as const,
    passwordHash: hashPasswordArgon2id(cleanPass),
    acceptedTermsAt: nowIso,
    createdAt: nowIso,
  };

  db.gatewayAccounts.push(newAccount);
  gatewayLoginLimiter.reset(req);
  createRoleSession(db, res, 'gateway', gatewayId);
  writeDb(db);

  res.status(201).json({
    authenticated: true,
    account: { id: newAccount.id, email: newAccount.email, provider: newAccount.provider },
  });
});

app.post('/api/gateway/login', (req, res) => {
  const rateCheck = gatewayLoginLimiter.check(req);
  if (!rateCheck.allowed) {
    res.status(429).json({ error: `Too many login attempts. Retry in ${rateCheck.retryAfterSec}s.` });
    return;
  }

  const db = readDb();
  const { email, password, acceptedTerms } = req.body ?? {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  if (!cleanEmail || !cleanPass) {
    res.status(400).json({ error: 'Email address and password are required.' });
    return;
  }
  if (acceptedTerms !== true) {
    res.status(400).json({ error: 'You must agree to the Terms & Conditions to continue.' });
    return;
  }

  const account = db.gatewayAccounts.find((a) => a.email.toLowerCase() === cleanEmail);
  if (account && account.provider === 'google' && !account.passwordHash) {
    res.status(401).json({ error: 'This account uses Sign in with Google. Please continue with Google.' });
    return;
  }
  if (!account || !account.passwordHash || !verifyPasswordArgon2id(cleanPass, account.passwordHash)) {
    gatewayLoginLimiter.recordFailure(req);
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  gatewayLoginLimiter.reset(req);
  account.acceptedTermsAt = new Date().toISOString();
  createRoleSession(db, res, 'gateway', account.id);
  writeDb(db);

  res.json({
    authenticated: true,
    account: {
      id: account.id,
      email: account.email,
      name: account.name,
      provider: account.provider ?? 'local',
    },
  });
});

app.post('/api/gateway/google', async (req, res) => {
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

  const { credential, acceptedTerms } = req.body ?? {};
  if (acceptedTerms !== true) {
    res.status(400).json({ error: 'You must agree to the Terms & Conditions to continue.' });
    return;
  }
  if (!credential || typeof credential !== 'string') {
    res.status(400).json({ error: 'Missing Google sign-in credential.' });
    return;
  }

  try {
    const verified = await verifyGoogleIdToken(credential, googleClientId);
    const db = readDb();
    const nowIso = new Date().toISOString();

    let account = db.gatewayAccounts.find(
      (a) => a.googleSub === verified.sub || a.email.toLowerCase() === verified.email
    );

    if (!account) {
      account = {
        id: `GW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        email: verified.email,
        name: verified.name,
        provider: 'google',
        googleSub: verified.sub,
        acceptedTermsAt: nowIso,
        createdAt: nowIso,
      };
      db.gatewayAccounts.push(account);
    } else {
      account.googleSub = verified.sub;
      if (verified.name) account.name = verified.name;
      if (!account.provider) account.provider = 'google';
      account.acceptedTermsAt = nowIso;
    }

    gatewayLoginLimiter.reset(req);
    createRoleSession(db, res, 'gateway', account.id);
    writeDb(db);

    res.json({
      authenticated: true,
      account: {
        id: account.id,
        email: account.email,
        name: account.name,
        provider: account.provider ?? 'google',
      },
    });
  } catch (err) {
    gatewayLoginLimiter.recordFailure(req);
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Google authentication verification failed.',
    });
  }
});

app.post('/api/gateway/logout', (req, res) => {
  const db = readDb();
  clearRoleSession(db, req, res, 'gateway');
  writeDb(db);
  res.json({ authenticated: false });
});

// ============================================================================
// PARTICIPANT AUTHENTICATION & PROTECTED ROUTES
// ============================================================================

app.post('/api/auth/register', (req, res) => {
  const rateCheck = participantLoginLimiter.check(req);
  if (!rateCheck.allowed) {
    res.status(429).json({ error: `Too many requests. Retry in ${rateCheck.retryAfterSec}s.` });
    return;
  }

  const db = readDb();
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
  if (db.participantAccounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const participantId = `HU27-P-${Math.floor(1000 + Math.random() * 8999)}`;
  let assignedTeamId = '';
  let assignedTeamName = '';
  let assignedBay = `BAY-${Math.floor(25 + Math.random() * 30)} // SECTOR C`;

  if (teamMode === 'join' && String(teamCode || '').trim()) {
    const code = String(teamCode).trim().toUpperCase();
    const existingTeam = db.teamsRegistry.find(
      (t) => t.teamCode.toUpperCase() === code || t.id.toUpperCase() === code
    );
    if (!existingTeam) {
      res.status(404).json({ error: `No registered team found with code "${code}".` });
      return;
    }
    if (existingTeam.members.length >= 4) {
      res.status(400).json({ error: `Team ${existingTeam.name} has already reached max capacity (4).` });
      return;
    }
    assignedTeamId = existingTeam.id;
    assignedTeamName = existingTeam.name;
    assignedBay = existingTeam.tableNumber;

    const newMemberEntry = {
      id: participantId,
      name: cleanName,
      role: String(role || 'Core Developer').trim(),
      email: cleanEmail,
      phone: cleanPhone || '+91 98000 00000',
      avatarUrl: createAvatarSvg(cleanName, '#D8D2C5'),
      isLeader: false,
      status: 'Confirmed' as const,
      college: cleanCollege || 'Tech Institute',
      branch: cleanBranch,
    };
    existingTeam.members.push(newMemberEntry);

    if (existingTeam.id === db.team.id) {
      db.team.members.push({
        id: participantId,
        name: cleanName,
        role: String(role || 'Core Developer').trim(),
        email: cleanEmail,
        avatarUrl: createAvatarSvg(cleanName, '#D8D2C5'),
        hasCustomAvatar: false,
        isLeader: false,
        status: 'Confirmed',
        skills: ['Full-Stack'],
        college: cleanCollege || 'Tech Institute',
        branch: cleanBranch,
        github: '',
        bio: '',
      });
    }
  } else {
    const cleanTeamName = String(teamName || `${cleanName.split(' ')[0]} SQUAD`).trim().toUpperCase();
    const cleanDomain = String(domain || 'AI & AUTOMATION').trim().toUpperCase();
    const cleanProject = String(projectName || 'NEXT ERA BUILD').trim().toUpperCase();
    assignedTeamId = `TEAM-${Math.floor(900 + Math.random() * 899)}`;
    assignedTeamName = cleanTeamName;
    const newCode = `HU27-${cleanTeamName.replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'SQUAD'}`;

    db.teamsRegistry.push({
      id: assignedTeamId,
      teamCode: newCode,
      name: cleanTeamName,
      domain: cleanDomain,
      projectName: cleanProject,
      projectSummary: 'Registered hackathon build project.',
      repoUrl: '',
      registrationStatus: 'Pending',
      paymentStatus: 'Pending',
      registeredAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      tableNumber: assignedBay,
      mentorAssigned: 'Pending Assignment',
      members: [
        {
          id: participantId,
          name: cleanName,
          role: String(role || 'Team Lead').trim(),
          email: cleanEmail,
          phone: cleanPhone || '+91 98000 00000',
          avatarUrl: createAvatarSvg(cleanName, '#B5122A'),
          isLeader: true,
          status: 'Confirmed',
          college: cleanCollege || 'Tech Institute',
          branch: cleanBranch,
        },
      ],
    });
  }

  const newAccount: StoredParticipantAccount = {
    id: participantId,
    email: cleanEmail,
    passwordHash: hashPasswordArgon2id(cleanPass),
    teamId: assignedTeamId,
    participant: {
      id: participantId,
      name: cleanName.toUpperCase(),
      role: String(role || 'TEAM LEAD // BUILDER').trim().toUpperCase(),
      email: cleanEmail,
      phone: cleanPhone || '+91 98000 00000',
      college: cleanCollege || 'Tech Institute',
      branch: cleanBranch,
      year: cleanYear,
      github: '',
      linkedin: '',
      portfolio: '',
      tShirtSize: 'L',
      dietaryPreference: 'Veg',
      skills: ['Full-Stack', 'Innovation'],
      avatarUrl: createAvatarSvg(cleanName, '#B5122A'),
      hasCustomAvatar: false,
      bio: 'Registered HackUtsav 27 participant.',
      checkInStatus: 'Not Checked In',
    },
    ticket: {
      participantId,
      ticketCode: `HU27-PASS-${participantId.slice(-4)}`,
      passType: 'FULL ACCESS // 24-HR HACKER PASS',
      seatZone: assignedBay,
      qrPayload: JSON.stringify({
        event: 'HACKUTSAV_27',
        participantId,
        team: assignedTeamName,
        status: 'REGISTERED',
      }),
      registrationStatus: 'Pending',
      issuedAt: new Date().toISOString(),
      gatePassPin: String(Math.floor(1000 + Math.random() * 8999)),
    },
    payment: {
      status: 'Pending',
      registrationStatus: 'Pending',
      feePerTeam: 800,
      currency: 'INR',
      lastUpdated: new Date().toISOString(),
      transactionRef: 'AWAITING PAYMENT',
      upiId: 'hackutsav27@okaxis',
      verifiedBy: 'Pending Verification',
      history: [],
    },
  };

  db.participantAccounts.push(newAccount);
  createRoleSession(db, res, 'participant', participantId);
  const saved = writeDb(db);
  broadcastSync('teams');
  res.status(201).json({
    authenticated: true,
    dashboard: toParticipantPayloadForAccount(saved, participantId),
  });
});

app.post('/api/auth/login', (req, res) => {
  const rateCheck = participantLoginLimiter.check(req);
  if (!rateCheck.allowed) {
    res.status(429).json({ error: `Too many login attempts. Retry in ${rateCheck.retryAfterSec}s.` });
    return;
  }

  const db = readDb();
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email address and password are required.' });
    return;
  }

  const normalized = String(email).trim().toLowerCase();
  const account = db.participantAccounts.find(
    (a) => a.email.toLowerCase() === normalized || a.id.toLowerCase() === normalized
  );

  if (!account || !verifyPasswordArgon2id(String(password), account.passwordHash)) {
    participantLoginLimiter.recordFailure(req);
    res.status(401).json({ error: 'Invalid participant email or password.' });
    return;
  }

  participantLoginLimiter.reset(req);
  createRoleSession(db, res, 'participant', account.id);
  const saved = writeDb(db);
  res.json({
    authenticated: true,
    dashboard: toParticipantPayloadForAccount(saved, account.id),
  });
});

app.post('/api/auth/logout', (req, res) => {
  const db = readDb();
  clearRoleSession(db, req, res, 'participant');
  writeDb(db);
  res.json({ authenticated: false });
});

app.get('/api/dashboard', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const payload = toParticipantPayloadForAccount(auth.db, auth.account.id);
  if (!payload) {
    res.status(404).json({ error: 'Participant account not found.' });
    return;
  }
  res.json(payload);
});

app.patch('/api/participant', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;

  const allowed = [
    'name',
    'role',
    'phone',
    'college',
    'branch',
    'year',
    'github',
    'linkedin',
    'portfolio',
    'tShirtSize',
    'dietaryPreference',
    'bio',
    'skills',
  ] as const;

  const updates = req.body ?? {};
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      (account.participant as unknown as Record<string, unknown>)[key] = updates[key];
      if (account.id === db.participant.id) {
        (db.participant as unknown as Record<string, unknown>)[key] = updates[key];
      }
    }
  }

  // Keep matching team member record synced
  const teamRec = db.teamsRegistry.find((t) => t.id === account.teamId);
  const teamMem = teamRec?.members.find((m) => m.id === account.id);
  if (teamMem) {
    if (typeof updates.name === 'string' && updates.name.trim()) teamMem.name = updates.name.trim();
    if (typeof updates.role === 'string' && updates.role.trim()) teamMem.role = updates.role.trim();
    if (typeof updates.phone === 'string') teamMem.phone = updates.phone.trim();
    if (typeof updates.college === 'string') teamMem.college = updates.college.trim();
    if (typeof updates.branch === 'string') teamMem.branch = updates.branch.trim();
  }

  if (account.teamId === db.team.id) {
    const leader = db.team.members.find((m) => m.id === account.id);
    if (leader) {
      if (typeof updates.name === 'string' && updates.name.trim()) leader.name = updates.name.trim();
      if (typeof updates.role === 'string' && updates.role.trim()) leader.role = updates.role.trim();
      if (typeof updates.college === 'string') leader.college = updates.college.trim();
      if (typeof updates.branch === 'string') leader.branch = updates.branch.trim();
      if (typeof updates.github === 'string') leader.github = updates.github.trim();
      if (typeof updates.bio === 'string') leader.bio = updates.bio.trim();
    }
  }

  const saved = writeDb(db);
  const pub = toParticipantPayloadForAccount(saved, account.id)!;
  broadcastSync('participant');
  res.json({ participant: pub.participant, team: pub.team });
});

const avatarRawParser = express.raw({
  type: '*/*',
  limit: MAX_AVATAR_BYTES + 1024,
});

function saveAvatarForId(
  db: StoreSchema,
  accountId: string,
  body: Buffer
): { error?: { status: number; message: string } } {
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
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
  const safeIdPrefix = accountId.replace(/[^a-zA-Z0-9_-]/g, '');
  const randomSuffix = crypto.randomBytes(12).toString('hex');
  const filename = `${safeIdPrefix}-${randomSuffix}.${detected.ext}`;
  const destPath = path.join(AVATARS_DIR, filename);

  const previous = db.avatars[accountId];
  fs.writeFileSync(destPath, body);
  if (previous && previous.filename !== filename) {
    removeAvatarFile(previous.filename);
  }

  db.avatars[accountId] = {
    filename,
    mimeType: detected.mimeType,
    sizeBytes: body.length,
    updatedAt: String(Date.now()),
  };
  return {};
}

function handleAvatarUpload(req: express.Request, res: express.Response): void {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;

  const targetId = req.params.participantId;
  if (targetId && targetId !== account.id) {
    res.status(403).json({ error: "Forbidden: cannot modify another participant's photograph." });
    return;
  }

  const result = saveAvatarForId(db, account.id, req.body);
  if (result.error) {
    res.status(result.error.status).json({ error: result.error.message });
    return;
  }

  const saved = writeDb(db);
  const pub = toParticipantPayloadForAccount(saved, account.id)!;
  broadcastSync('avatar');
  res.status(200).json({ participant: pub.participant, team: pub.team });
}

function handleAvatarDelete(req: express.Request, res: express.Response): void {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;

  const targetId = req.params.participantId;
  if (targetId && targetId !== account.id) {
    res.status(403).json({ error: "Forbidden: cannot delete another participant's photograph." });
    return;
  }

  const existing = db.avatars[account.id];
  if (existing) {
    removeAvatarFile(existing.filename);
    delete db.avatars[account.id];
  }

  const saved = writeDb(db);
  const pub = toParticipantPayloadForAccount(saved, account.id)!;
  broadcastSync('avatar');
  res.json({ participant: pub.participant, team: pub.team });
}

app.post('/api/profile/avatar', avatarRawParser, handleAvatarUpload);
app.post('/api/participants/:participantId/avatar', avatarRawParser, handleAvatarUpload);
app.delete('/api/profile/avatar', handleAvatarDelete);
app.delete('/api/participants/:participantId/avatar', handleAvatarDelete);

app.use(
  (
    err: Error & { type?: string; status?: number },
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err?.type === 'entity.too.large' || err?.status === 413) {
      res.status(413).json({ error: 'Image exceeds maximum allowed size of 5 MB.' });
      return;
    }
    next(err);
  }
);

app.get('/api/avatars/:participantId', (req, res) => {
  const db = readDb();
  const requestedId = String(req.params.participantId || '');
  const adminAuthorized = isAdminRequest(req, db);
  const volunteerId = getSessionFromCookie(db, req, 'volunteer');
  const participantId = getSessionFromCookie(db, req, 'participant');

  if (!adminAuthorized && !volunteerId && !participantId) {
    res.status(401).json({ error: 'Authentication required to view participant photographs.' });
    return;
  }

  const isVolunteerSelf = Boolean(volunteerId && requestedId === volunteerId);
  let isParticipantSelfOrTeammate = false;
  if (participantId) {
    const acc = db.participantAccounts.find((a) => a.id === participantId);
    const team = acc ? db.teamsRegistry.find((t) => t.id === acc.teamId) : undefined;
    isParticipantSelfOrTeammate = Boolean(
      acc && (requestedId === acc.id || team?.members.some((m) => m.id === requestedId))
    );
  }

  if (!adminAuthorized && !isVolunteerSelf && !isParticipantSelfOrTeammate) {
    res.status(403).json({ error: 'Forbidden: participant is outside your registered team.' });
    return;
  }

  const meta = db.avatars?.[requestedId];
  if (!meta) {
    res.status(404).json({ error: 'No custom photograph uploaded for this participant.' });
    return;
  }

  const safeFilename = path.basename(meta.filename);
  const filePath = path.join(AVATARS_DIR, safeFilename);
  if (!filePath.startsWith(AVATARS_DIR) || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Stored photograph not found.' });
    return;
  }

  res.setHeader('Content-Type', meta.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=60');
  fs.createReadStream(filePath).pipe(res);
});

app.patch('/api/team', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;

  const teamRec = db.teamsRegistry.find((t) => t.id === account.teamId);
  if (!teamRec) {
    res.status(404).json({ error: 'Team record not found.' });
    return;
  }

  const { name, domain, projectName, projectSummary, repoUrl } = req.body ?? {};
  if (typeof name === 'string' && name.trim()) teamRec.name = name.trim().toUpperCase();
  if (typeof domain === 'string' && domain.trim()) teamRec.domain = domain.trim().toUpperCase();
  if (typeof projectName === 'string' && projectName.trim()) {
    teamRec.projectName = projectName.trim().toUpperCase();
  }
  if (typeof projectSummary === 'string') teamRec.projectSummary = projectSummary.trim();
  if (typeof repoUrl === 'string') teamRec.repoUrl = repoUrl.trim();

  if (teamRec.id === db.team.id) {
    db.team.name = teamRec.name;
    db.team.domain = teamRec.domain;
    db.team.projectName = teamRec.projectName;
    db.team.projectSummary = teamRec.projectSummary;
    db.team.repoUrl = teamRec.repoUrl;
  }

  const saved = writeDb(db);
  broadcastSync('team');
  res.json({ team: toParticipantPayloadForAccount(saved, account.id)!.team });
});

app.post('/api/team/members', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;

  const teamRec = db.teamsRegistry.find((t) => t.id === account.teamId);
  if (!teamRec) {
    res.status(404).json({ error: 'Team record not found.' });
    return;
  }
  if (teamRec.members.length >= 4) {
    res.status(400).json({ error: 'Maximum team capacity (4) reached.' });
    return;
  }
  const { name, role, email } = req.body ?? {};
  if (!name || !email) {
    res.status(400).json({ error: 'Name and email are required.' });
    return;
  }

  const memberName = String(name).trim();
  const memberId = `HU27-P-${Math.floor(1000 + Math.random() * 8999)}`;
  teamRec.members.push({
    id: memberId,
    name: memberName,
    role: String(role || 'Core Developer').trim(),
    email: String(email).trim(),
    phone: '+91 98000 00000',
    avatarUrl: createAvatarSvg(memberName, '#B5122A'),
    isLeader: false,
    status: 'Pending',
    college: account.participant.college,
    branch: 'Engineering & Technology',
  });

  if (teamRec.id === db.team.id) {
    db.team.members.push({
      id: memberId,
      name: memberName,
      role: String(role || 'Core Developer').trim(),
      email: String(email).trim(),
      avatarUrl: createAvatarSvg(memberName, '#B5122A'),
      hasCustomAvatar: false,
      isLeader: false,
      status: 'Pending',
      skills: ['Full-Stack'],
      college: account.participant.college,
      branch: 'Engineering & Technology',
      github: '',
      bio: '',
    });
  }

  const saved = writeDb(db);
  broadcastSync('team');
  res.status(201).json({ team: toParticipantPayloadForAccount(saved, account.id)!.team });
});

app.post('/api/payment/submit', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;

  const { transactionRef, method, note } = req.body ?? {};
  if (!transactionRef || String(transactionRef).trim().length < 6) {
    res.status(400).json({ error: 'Please enter a valid transaction reference ID (min 6 chars).' });
    return;
  }

  const teamRec = db.teamsRegistry.find((t) => t.id === account.teamId);
  const ref = String(transactionRef).trim().toUpperCase();
  const payId = `PAY-${Math.floor(200 + Math.random() * 799)}`;
  const dateStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';
  const methodStr = String(method || 'UPI Instant Transfer');
  const noteStr = String(note || 'Submitted for verification by participant.');

  account.payment.transactionRef = ref;
  account.payment.status = 'Pending';
  account.payment.lastUpdated = new Date().toISOString();
  account.payment.history.unshift({
    id: payId,
    date: dateStr,
    amount: account.payment.feePerTeam,
    currency: account.payment.currency,
    method: methodStr,
    transactionRef: ref,
    status: 'Pending',
    note: noteStr,
  });

  if (account.id === db.participant.id) {
    db.payment = structuredClone(account.payment);
  }
  if (teamRec) teamRec.paymentStatus = 'Pending';

  db.paymentsRegistry.unshift({
    id: payId,
    participantId: account.id,
    participantName: account.participant.name,
    teamId: account.teamId,
    teamName: teamRec?.name ?? 'TEAM',
    amount: account.payment.feePerTeam,
    currency: account.payment.currency,
    date: dateStr,
    method: methodStr,
    transactionRef: ref,
    status: 'Pending',
    note: noteStr,
  });

  const saved = writeDb(db);
  broadcastSync('payments');
  res.json({ payment: toParticipantPayloadForAccount(saved, account.id)!.payment });
});

app.patch('/api/schedule/:id/bookmark', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db } = auth;
  const item = db.schedule.find((s) => s.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Schedule item not found' });
    return;
  }
  item.bookmarked = !item.bookmarked;
  const saved = writeDb(db);
  res.json({ schedule: toPublicPayload(saved).schedule });
});

app.patch('/api/food/:id/confirm', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db } = auth;
  const item = db.foodSchedule.find((f) => f.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Food slot not found' });
    return;
  }
  item.preferenceConfirmed = !item.preferenceConfirmed;
  const saved = writeDb(db);
  res.json({ foodSchedule: toPublicPayload(saved).foodSchedule });
});

app.patch('/api/announcements/:id/read', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db } = auth;
  const item = db.announcements.find((a) => a.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Announcement not found' });
    return;
  }
  item.read = true;
  const saved = writeDb(db);
  res.json({ announcements: toPublicPayload(saved).announcements });
});

app.post('/api/announcements/read-all', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db } = auth;
  db.announcements = db.announcements.map((a) => ({ ...a, read: true }));
  const saved = writeDb(db);
  res.json({ announcements: toPublicPayload(saved).announcements });
});

app.post('/api/contact', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;
  const teamRec = db.teamsRegistry.find((t) => t.id === account.teamId);

  const { subject, category, message } = req.body ?? {};
  if (!subject || !message) {
    res.status(400).json({ error: 'Subject and message are required.' });
    return;
  }
  const ticket = {
    id: `SUP-${Math.floor(400 + Math.random() * 599)}`,
    subject: String(subject).trim(),
    category: (category || 'General') as 'General',
    message: String(message).trim(),
    status: 'Open' as const,
    createdAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    senderName: account.participant.name,
    participantId: account.id,
    teamName: teamRec?.name ?? 'TEAM',
    read: false,
  };
  db.contactTickets.unshift(ticket);
  const saved = writeDb(db);
  broadcastSync('contacts');
  res.status(201).json({
    contactTickets: toParticipantPayloadForAccount(saved, account.id)!.contactTickets,
    created: ticket,
  });
});

app.post('/api/requests', (req, res) => {
  const auth = requireParticipantAuth(req, res);
  if (!auth) return;
  const { db, account } = auth;
  const teamRec = db.teamsRegistry.find((t) => t.id === account.teamId);

  const { category, message } = req.body ?? {};
  if (!message || String(message).trim().length < 5) {
    res.status(400).json({ error: 'Please describe your request (minimum 5 characters).' });
    return;
  }
  const requestItem = {
    id: `REQ-${Math.floor(300 + Math.random() * 699)}`,
    participantId: account.id,
    participantName: account.participant.name,
    teamId: account.teamId,
    teamName: teamRec?.name ?? 'TEAM',
    category: (category || 'General Request') as 'General Request',
    message: String(message).trim(),
    submittedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    status: 'New' as const,
  };
  db.participantRequests.unshift(requestItem);
  const saved = writeDb(db);
  broadcastSync('requests');
  res.status(201).json({
    participantRequests: toParticipantPayloadForAccount(saved, account.id)!.participantRequests,
    created: requestItem,
  });
});

// ============================================================================
// VOLUNTEER (HACKCREW) AUTHENTICATION & PROTECTED ROUTES
// ============================================================================

app.post('/api/volunteer/login', (req, res) => {
  const rateCheck = volunteerLoginLimiter.check(req);
  if (!rateCheck.allowed) {
    res.status(429).json({
      error: `Too many login attempts. Retry in ${rateCheck.retryAfterSec}s.`,
    });
    return;
  }

  const db = readDb();
  const { email, username, password } = req.body ?? {};
  const identifier = email ?? username;
  if (!identifier || !password) {
    res.status(400).json({ error: 'Volunteer email address and password are required.' });
    return;
  }

  const normalized = String(identifier).trim().toLowerCase();
  const volunteer = db.volunteers.find((v) => v.email.toLowerCase() === normalized);

  if (!volunteer || !verifyPasswordArgon2id(String(password), volunteer.passwordHash)) {
    volunteerLoginLimiter.recordFailure(req);
    res.status(401).json({ error: 'Unauthorized volunteer email or invalid password.' });
    return;
  }

  if (!volunteer.active) {
    res.status(403).json({ error: 'Your HACKCREW volunteer account has been deactivated by an administrator.' });
    return;
  }

  volunteerLoginLimiter.reset(req);
  createRoleSession(db, res, 'volunteer', volunteer.id);
  const saved = writeDb(db);
  res.json({
    authenticated: true,
    dashboard: toVolunteerPayload(saved, volunteer.id),
  });
});

app.post('/api/volunteer/logout', (req, res) => {
  const db = readDb();
  clearRoleSession(db, req, res, 'volunteer');
  writeDb(db);
  res.json({ authenticated: false });
});

app.get('/api/volunteer/dashboard', (req, res) => {
  const auth = requireVolunteerAuth(req, res);
  if (!auth) return;
  const payload = toVolunteerPayload(auth.db, auth.volunteerId);
  if (!payload) {
    res.status(403).json({ error: 'Volunteer access denied.' });
    return;
  }
  res.json(payload);
});

app.patch('/api/volunteer/profile', (req, res) => {
  const auth = requireVolunteerAuth(req, res);
  if (!auth) return;

  const { db, volunteerId } = auth;
  const volunteer = db.volunteers.find((v) => v.id === volunteerId);
  if (!volunteer) {
    res.status(404).json({ error: 'Volunteer record not found.' });
    return;
  }

  const body = req.body ?? {};
  // Strictly forbid changing role, active status, responsibilities, or permissions
  if (
    body.role !== undefined ||
    body.active !== undefined ||
    body.responsibilities !== undefined ||
    body.permissions !== undefined
  ) {
    res.status(403).json({ error: 'Forbidden: volunteers cannot modify their role or permissions.' });
    return;
  }

  if (typeof body.name === 'string' && body.name.trim()) volunteer.name = body.name.trim().toUpperCase();
  if (typeof body.email === 'string' && body.email.trim()) volunteer.email = body.email.trim();
  if (typeof body.phone === 'string' && body.phone.trim()) volunteer.phone = body.phone.trim();
  if (typeof body.bio === 'string') volunteer.bio = body.bio.trim();

  const saved = writeDb(db);
  broadcastSync('volunteer');
  const updated = saved.volunteers.find((v) => v.id === volunteerId)!;
  res.json({ volunteer: sanitizeVolunteer(updated) });
});

app.post('/api/volunteer/avatar', avatarRawParser, (req, res) => {
  const auth = requireVolunteerAuth(req, res);
  if (!auth) return;

  const result = saveAvatarForId(auth.db, auth.volunteerId, req.body);
  if (result.error) {
    res.status(result.error.status).json({ error: result.error.message });
    return;
  }

  const saved = writeDb(auth.db);
  broadcastSync('volunteer');
  const updated = saved.volunteers.find((v) => v.id === auth.volunteerId)!;
  res.json({ volunteer: sanitizeVolunteer(updated) });
});

app.delete('/api/volunteer/avatar', (req, res) => {
  const auth = requireVolunteerAuth(req, res);
  if (!auth) return;

  const existing = auth.db.avatars[auth.volunteerId];
  if (existing) {
    removeAvatarFile(existing.filename);
    delete auth.db.avatars[auth.volunteerId];
  }

  const saved = writeDb(auth.db);
  broadcastSync('volunteer');
  const updated = saved.volunteers.find((v) => v.id === auth.volunteerId)!;
  res.json({ volunteer: sanitizeVolunteer(updated) });
});

// ============================================================================
// ADMINISTRATOR AUTHENTICATION & PROTECTED MANAGEMENT ROUTES
// ============================================================================

app.post('/api/admin/login', (req, res) => {
  const rateCheck = adminLoginLimiter.check(req);
  if (!rateCheck.allowed) {
    res.status(429).json({
      error: `Too many failed admin login attempts. Locked for ${rateCheck.retryAfterSec}s.`,
    });
    return;
  }

  const db = readDb();
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }

  const matchesUser = String(username).trim() === db.adminAccount.username;
  const matchesPass = verifyPasswordArgon2id(String(password), db.adminAccount.passwordHash);

  if (!matchesUser || !matchesPass) {
    adminLoginLimiter.recordFailure(req);
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  adminLoginLimiter.reset(req);
  db.adminAccount.lastLoginAt = new Date().toISOString();
  createRoleSession(db, res, 'admin', db.adminAccount.username);
  const saved = writeDb(db);

  res.json({
    authenticated: true,
    mustChangePassword: saved.adminAccount.mustChangePassword,
    admin: sanitizeAdmin(saved.adminAccount),
  });
});

app.post('/api/admin/logout', (req, res) => {
  const db = readDb();
  clearRoleSession(db, req, res, 'admin');
  writeDb(db);
  res.json({ authenticated: false });
});

app.get('/api/admin/me', (req, res) => {
  const db = readDb();
  const adminSubject = getSessionFromCookie(db, req, 'admin');
  if (!adminSubject) {
    res.status(401).json({ authenticated: false });
    return;
  }
  res.json({
    authenticated: true,
    mustChangePassword: db.adminAccount.mustChangePassword,
    admin: sanitizeAdmin(db.adminAccount),
  });
});

app.post('/api/admin/change-password', (req, res) => {
  const db = requireAdminAuth(req, res, false);
  if (!db) return;

  const { currentPassword, newPassword } = req.body ?? {};
  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Current password and new password are required.' });
    return;
  }

  if (!verifyPasswordArgon2id(String(currentPassword), db.adminAccount.passwordHash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextPass = String(newPassword);
  if (nextPass.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  if (verifyPasswordArgon2id(nextPass, db.adminAccount.passwordHash)) {
    res.status(400).json({ error: 'New password must be different from the current initial password.' });
    return;
  }

  db.adminAccount.passwordHash = hashPasswordArgon2id(nextPass);
  db.adminAccount.mustChangePassword = false;
  const saved = writeDb(db);

  res.json({
    ok: true,
    mustChangePassword: false,
    admin: sanitizeAdmin(saved.adminAccount),
  });
});

app.get('/api/admin/dashboard', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;
  res.json(toAdminPayload(db));
});

app.patch('/api/admin/profile', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const { name, email, phone } = req.body ?? {};
  if (typeof name === 'string' && name.trim()) db.adminAccount.name = name.trim().toUpperCase();
  if (typeof email === 'string' && email.trim()) db.adminAccount.email = email.trim();
  if (typeof phone === 'string' && phone.trim()) db.adminAccount.phone = phone.trim();

  const saved = writeDb(db);
  res.json({ admin: sanitizeAdmin(saved.adminAccount) });
});

// ---------------- CENTRALIZED SHARED TIMER CONTROL (ADMIN ONLY) ----------------

function appendTimerAudit(
  db: StoreSchema,
  action: 'Started' | 'Stopped' | 'Resumed' | 'Reset' | 'Duration Changed',
  detail: string
): void {
  db.eventTimer.auditLog.unshift({
    id: `TMR-${Math.floor(100 + Math.random() * 899)}`,
    action,
    adminUsername: db.adminAccount.username,
    timestamp: new Date().toISOString(),
    detail,
  });
  if (db.eventTimer.auditLog.length > 50) {
    db.eventTimer.auditLog = db.eventTimer.auditLog.slice(0, 50);
  }
}

app.post('/api/admin/timer/start', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const nowIso = new Date().toISOString();
  const live = computeLiveTimerSnapshot(db.eventTimer);
  if (live.status === 'running') {
    res.json({ eventTimer: live });
    return;
  }

  const startRem = live.remainingSeconds > 0 ? live.remainingSeconds : db.eventTimer.durationSeconds;
  db.eventTimer.remainingSecondsAtUpdate = startRem;
  db.eventTimer.remainingSeconds = startRem;
  db.eventTimer.status = 'running';
  db.eventTimer.startedAt = db.eventTimer.startedAt ?? nowIso;
  db.eventTimer.lastUpdatedAt = nowIso;
  db.eventTimer.updatedBy = db.adminAccount.username;
  appendTimerAudit(db, 'Started', `Timer started with ${Math.floor(startRem / 3600)}h remaining.`);

  const saved = writeDb(db);
  const snap = computeLiveTimerSnapshot(saved.eventTimer);
  broadcastTimer();
  res.json({ eventTimer: snap });
});

app.post('/api/admin/timer/stop', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const live = computeLiveTimerSnapshot(db.eventTimer);
  const nowIso = new Date().toISOString();
  db.eventTimer.remainingSecondsAtUpdate = live.remainingSeconds;
  db.eventTimer.remainingSeconds = live.remainingSeconds;
  db.eventTimer.status = 'paused';
  db.eventTimer.lastUpdatedAt = nowIso;
  db.eventTimer.updatedBy = db.adminAccount.username;
  appendTimerAudit(db, 'Stopped', `Timer paused at ${live.remainingSeconds}s remaining.`);

  const saved = writeDb(db);
  const snap = computeLiveTimerSnapshot(saved.eventTimer);
  broadcastTimer();
  res.json({ eventTimer: snap });
});

app.post('/api/admin/timer/resume', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  if (db.eventTimer.remainingSecondsAtUpdate <= 0) {
    res.status(400).json({ error: 'Timer has 0 seconds remaining. Reset or change duration first.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.eventTimer.status = 'running';
  db.eventTimer.startedAt = db.eventTimer.startedAt ?? nowIso;
  db.eventTimer.lastUpdatedAt = nowIso;
  db.eventTimer.updatedBy = db.adminAccount.username;
  appendTimerAudit(
    db,
    'Resumed',
    `Timer resumed from ${db.eventTimer.remainingSecondsAtUpdate}s remaining.`
  );

  const saved = writeDb(db);
  const snap = computeLiveTimerSnapshot(saved.eventTimer);
  broadcastTimer();
  res.json({ eventTimer: snap });
});

app.post('/api/admin/timer/reset', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const nowIso = new Date().toISOString();
  db.eventTimer.remainingSecondsAtUpdate = db.eventTimer.durationSeconds;
  db.eventTimer.remainingSeconds = db.eventTimer.durationSeconds;
  db.eventTimer.status = 'idle';
  db.eventTimer.startedAt = null;
  db.eventTimer.lastUpdatedAt = nowIso;
  db.eventTimer.updatedBy = db.adminAccount.username;
  appendTimerAudit(
    db,
    'Reset',
    `Timer reset to configured duration (${(db.eventTimer.durationSeconds / 3600).toFixed(2)} hours).`
  );

  const saved = writeDb(db);
  const snap = computeLiveTimerSnapshot(saved.eventTimer);
  broadcastTimer();
  res.json({ eventTimer: snap });
});

app.post('/api/admin/timer/duration', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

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
  db.eventTimer.durationSeconds = nextSeconds;
  db.eventTimer.remainingSecondsAtUpdate = nextSeconds;
  db.eventTimer.remainingSeconds = nextSeconds;
  db.eventTimer.status = 'idle';
  db.eventTimer.startedAt = null;
  db.eventTimer.lastUpdatedAt = nowIso;
  db.eventTimer.updatedBy = db.adminAccount.username;
  appendTimerAudit(
    db,
    'Duration Changed',
    `Duration set to ${Math.floor(nextSeconds / 3600)}h ${Math.floor((nextSeconds % 3600) / 60)}m.`
  );

  const saved = writeDb(db);
  const snap = computeLiveTimerSnapshot(saved.eventTimer);
  broadcastTimer();
  res.json({ eventTimer: snap });
});

// ---------------- ADMIN TEAM & PARTICIPANT MANAGEMENT ----------------

app.patch('/api/admin/teams/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const team = db.teamsRegistry.find((t) => t.id === req.params.id);
  if (!team) {
    res.status(404).json({ error: 'Team not found.' });
    return;
  }

  const { registrationStatus, tableNumber, mentorAssigned } = req.body ?? {};
  if (registrationStatus === 'Confirmed' || registrationStatus === 'Pending') {
    team.registrationStatus = registrationStatus;
    if (team.id === db.team.id) {
      db.payment.registrationStatus = registrationStatus;
      db.ticket.registrationStatus = registrationStatus;
    }
  }
  if (typeof tableNumber === 'string' && tableNumber.trim()) {
    team.tableNumber = tableNumber.trim().toUpperCase();
    if (team.id === db.team.id) db.team.tableNumber = team.tableNumber;
  }
  if (typeof mentorAssigned === 'string' && mentorAssigned.trim()) {
    team.mentorAssigned = mentorAssigned.trim();
    if (team.id === db.team.id) db.team.mentorAssigned = team.mentorAssigned;
  }

  const saved = writeDb(db);
  broadcastSync('teams');
  res.json(toAdminPayload(saved));
});

app.patch('/api/admin/participants/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const targetId = req.params.id;
  const { status, checkInStatus } = req.body ?? {};

  let found = false;
  for (const team of db.teamsRegistry) {
    const m = team.members.find((mem) => mem.id === targetId);
    if (m) {
      found = true;
      if (status === 'Confirmed' || status === 'Pending') m.status = status;
    }
  }
  if (targetId === db.participant.id) {
    found = true;
    if (checkInStatus === 'Not Checked In' || checkInStatus === 'Pre-Verified' || checkInStatus === 'Checked In') {
      db.participant.checkInStatus = checkInStatus;
    }
    const primaryMem = db.team.members.find((m) => m.id === targetId);
    if (primaryMem && (status === 'Confirmed' || status === 'Pending')) {
      primaryMem.status = status;
    }
  }

  if (!found) {
    res.status(404).json({ error: 'Participant not found.' });
    return;
  }

  const saved = writeDb(db);
  broadcastSync('participants');
  res.json(toAdminPayload(saved));
});

// ---------------- ADMIN PAYMENT HISTORY & VERIFICATION ----------------

app.patch('/api/admin/payments/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const payment = db.paymentsRegistry.find((p) => p.id === req.params.id);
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

  const prevStatus = payment.status;
  payment.status = status;
  payment.note = String(evidenceNote).trim();

  const team = db.teamsRegistry.find((t) => t.id === payment.teamId);
  if (team) {
    team.paymentStatus = status;
  }

  // Sync primary participant payment history if matching
  if (payment.teamId === db.team.id) {
    if (status === 'Verified' || status === 'Pending' || status === 'Rejected') {
      db.payment.status = status;
      db.payment.lastUpdated = new Date().toISOString();
      db.payment.verifiedBy = `Admin (${db.adminAccount.username})`;
    }
    const histMatch = db.payment.history.find((h) => h.id === payment.id);
    if (histMatch && (status === 'Verified' || status === 'Pending' || status === 'Rejected')) {
      histMatch.status = status;
      histMatch.note = payment.note;
    }
  }

  db.paymentAuditLog.unshift({
    id: `PAUD-${Math.floor(100 + Math.random() * 899)}`,
    paymentId: payment.id,
    previousStatus: prevStatus,
    newStatus: status,
    adminUsername: db.adminAccount.username,
    timestamp: new Date().toISOString(),
    evidenceNote: String(evidenceNote).trim(),
  });

  const saved = writeDb(db);
  broadcastSync('payments');
  res.json(toAdminPayload(saved));
});

// ---------------- ADMIN EVENT SCHEDULE CRUD ----------------

app.post('/api/admin/schedule', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const { day, dateLabel, time, endTime, title, description, venue, category, progress } = req.body ?? {};
  if (!day || !time || !title || !venue) {
    res.status(400).json({ error: 'Day, start time, title, and venue are required.' });
    return;
  }

  db.schedule.push({
    id: `SCH-${Math.floor(10 + Math.random() * 89)}`,
    day: String(day).trim().toUpperCase(),
    dateLabel: String(dateLabel || '19 FEB 2027').trim().toUpperCase(),
    time: String(time).trim(),
    endTime: endTime ? String(endTime).trim() : undefined,
    title: String(title).trim(),
    description: String(description || '').trim(),
    venue: String(venue).trim(),
    category: (category || 'Coding') as 'Coding',
    progress: (progress || 'upcoming') as 'upcoming',
    bookmarked: false,
  });

  const saved = writeDb(db);
  broadcastSync('schedule');
  res.status(201).json({ schedule: saved.schedule });
});

app.patch('/api/admin/schedule/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const item = db.schedule.find((s) => s.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Schedule item not found.' });
    return;
  }

  const fields = ['day', 'dateLabel', 'time', 'endTime', 'title', 'description', 'venue', 'category', 'progress'] as const;
  const body = req.body ?? {};
  for (const field of fields) {
    if (body[field] !== undefined) {
      (item as unknown as Record<string, unknown>)[field] = body[field];
    }
  }

  const saved = writeDb(db);
  broadcastSync('schedule');
  res.json({ schedule: saved.schedule });
});

app.delete('/api/admin/schedule/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const before = db.schedule.length;
  db.schedule = db.schedule.filter((s) => s.id !== req.params.id);
  if (db.schedule.length === before) {
    res.status(404).json({ error: 'Schedule item not found.' });
    return;
  }

  const saved = writeDb(db);
  broadcastSync('schedule');
  res.json({ schedule: saved.schedule });
});

// ---------------- ADMIN PARTICIPANT REQUESTS & CONTACT MESSAGES ----------------

app.patch('/api/admin/requests/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const item = db.participantRequests.find((r) => r.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Request not found.' });
    return;
  }

  const { status, adminNote } = req.body ?? {};
  if (status === 'New' || status === 'Under Review' || status === 'Resolved' || status === 'Rejected') {
    item.status = status;
  }
  if (typeof adminNote === 'string') item.adminNote = adminNote.trim();

  const saved = writeDb(db);
  broadcastSync('requests');
  res.json({ requests: saved.participantRequests });
});

app.patch('/api/admin/contacts/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const msg = db.contactTickets.find((c) => c.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'Contact message not found.' });
    return;
  }

  const { read, status, reply } = req.body ?? {};
  if (typeof read === 'boolean') msg.read = read;
  if (status === 'Open' || status === 'Responded' || status === 'Resolved') {
    msg.status = status;
  }
  if (typeof reply === 'string' && reply.trim()) {
    msg.reply = reply.trim();
    msg.read = true;
    if (msg.status === 'Open') msg.status = 'Responded';
  }

  const saved = writeDb(db);
  broadcastSync('contacts');
  res.json({ contactMessages: saved.contactTickets });
});

// ---------------- ADMIN ANNOUNCEMENTS CRUD ----------------

app.post('/api/admin/announcements', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const { title, message, priority, category } = req.body ?? {};
  if (!title || !message) {
    res.status(400).json({ error: 'Title and message are required.' });
    return;
  }

  db.announcements.unshift({
    id: `ANN-${Math.floor(10 + Math.random() * 89)}`,
    title: String(title).trim().toUpperCase(),
    message: String(message).trim(),
    author: db.adminAccount.name,
    priority: (priority || 'normal') as 'normal',
    timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    read: false,
    category: String(category || 'COMMAND').trim().toUpperCase(),
  });

  const saved = writeDb(db);
  broadcastSync('announcements');
  res.status(201).json({ announcements: saved.announcements });
});

app.patch('/api/admin/announcements/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const ann = db.announcements.find((a) => a.id === req.params.id);
  if (!ann) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }

  const { title, message, priority, category } = req.body ?? {};
  if (typeof title === 'string' && title.trim()) ann.title = title.trim().toUpperCase();
  if (typeof message === 'string' && message.trim()) ann.message = message.trim();
  if (priority === 'critical' || priority === 'normal' || priority === 'update') ann.priority = priority;
  if (typeof category === 'string' && category.trim()) ann.category = category.trim().toUpperCase();

  const saved = writeDb(db);
  broadcastSync('announcements');
  res.json({ announcements: saved.announcements });
});

app.delete('/api/admin/announcements/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const before = db.announcements.length;
  db.announcements = db.announcements.filter((a) => a.id !== req.params.id);
  if (db.announcements.length === before) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }

  const saved = writeDb(db);
  broadcastSync('announcements');
  res.json({ announcements: saved.announcements });
});

// ---------------- ADMIN VOLUNTEER MANAGEMENT ----------------

app.post('/api/admin/volunteers', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const { username, password, name, role, email, phone, responsibilities, shift, zone } = req.body ?? {};
  if (!username || !password || !name || !role) {
    res.status(400).json({ error: 'Username, initial password, name, and role are required.' });
    return;
  }
  if (String(password).length < 6) {
    res.status(400).json({ error: 'Volunteer password must be at least 6 characters.' });
    return;
  }

  const uname = String(username).trim().toLowerCase();
  if (db.volunteers.some((v) => v.username.toLowerCase() === uname)) {
    res.status(409).json({ error: 'Volunteer username already exists.' });
    return;
  }

  const vName = String(name).trim().toUpperCase();
  const id = `HC27-V-${Math.floor(200 + Math.random() * 799)}`;
  db.volunteers.push({
    id,
    username: uname,
    passwordHash: hashPasswordArgon2id(String(password)),
    name: vName,
    role: String(role).trim().toUpperCase(),
    email: String(email || `${uname}@hackcrew.in`).trim(),
    phone: String(phone || '+91 98000 00000').trim(),
    responsibilities: Array.isArray(responsibilities)
      ? responsibilities.map((r) => String(r).trim()).filter(Boolean)
      : String(responsibilities || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
    shift: String(shift || 'SHIFT A (07:30 AM – 07:30 PM IST)').trim(),
    zone: String(zone || 'MAIN INNOVATION ARENA').trim(),
    bio: '',
    avatarUrl: createAvatarSvg(vName, '#B5122A'),
    hasCustomAvatar: false,
    active: true,
    createdAt: new Date().toISOString(),
  });

  const saved = writeDb(db);
  broadcastSync('volunteers');
  res.status(201).json({ volunteers: saved.volunteers.map(sanitizeVolunteer) });
});

app.patch('/api/admin/volunteers/:id', (req, res) => {
  const db = requireAdminAuth(req, res, true);
  if (!db) return;

  const vol = db.volunteers.find((v) => v.id === req.params.id);
  if (!vol) {
    res.status(404).json({ error: 'Volunteer not found.' });
    return;
  }

  const { name, role, email, phone, responsibilities, shift, zone, active } = req.body ?? {};
  if (typeof name === 'string' && name.trim()) vol.name = name.trim().toUpperCase();
  if (typeof role === 'string' && role.trim()) vol.role = role.trim().toUpperCase();
  if (typeof email === 'string' && email.trim()) vol.email = email.trim();
  if (typeof phone === 'string' && phone.trim()) vol.phone = phone.trim();
  if (typeof shift === 'string' && shift.trim()) vol.shift = shift.trim();
  if (typeof zone === 'string' && zone.trim()) vol.zone = zone.trim();
  if (typeof active === 'boolean') {
    vol.active = active;
    if (!active) {
      db.sessions = db.sessions.filter((s) => !(s.role === 'volunteer' && s.subjectId === vol.id));
    }
  }
  if (responsibilities !== undefined) {
    vol.responsibilities = Array.isArray(responsibilities)
      ? responsibilities.map((r) => String(r).trim()).filter(Boolean)
      : String(responsibilities)
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
  }

  const saved = writeDb(db);
  broadcastSync('volunteers');
  res.json({ volunteers: saved.volunteers.map(sanitizeVolunteer) });
});

// Serve production build when present (supports SPA routes /, /volunteer, /admin, /admin/login)
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[HACKUTSAV '27 API] Listening on http://localhost:${PORT}`);
});
