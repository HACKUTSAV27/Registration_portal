import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { env } from '../config/env.js';
import { sbInsert, sbSelectSingle, sbUpdate } from '../data/supabaseClient.js';
import {
  bootstrapSupabaseStore,
  type DbGatewayAccountRow,
  type DbUserRow,
  findUserByIdentifier,
  participantCodeOf,
  splitFullName,
} from '../data/supabaseStore.js';
import { asyncHandler } from '../lib/errors.js';
import { sseHub } from '../lib/sse.js';
import {
  consumeLimiter,
  gatewayLoginLimiter,
  signupBurstLimiter,
  signupLimiter,
} from '../middleware/security.js';
import { isDisposableEmail } from '../lib/validation.js';
import {
  clearRoleSession,
  createRoleSession,
  getSessionFromCookie,
  handleGatewayMigrationError,
  logAuthAttempt,
  verifyGoogleIdToken,
} from '../middleware/session.js';
import { hashPasswordArgon2id, verifyPasswordArgon2id } from '../security/auth.js';

export const gatewayRouter = Router();

function redirectPathForRole(
  role: 'admin' | 'volunteer' | 'participant' | 'gateway',
  landingOnly = false
): string {
  if (role === 'admin') return '/admin';
  if (role === 'volunteer') return landingOnly ? '/landing' : '/volunteer';
  if (role === 'participant') return '/participant/dashboard';
  return '/participant/login';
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
    password_hash: password ? await hashPasswordArgon2id(password) : null,
    display_role: 'PENDING VOLUNTEER',
    responsibilities: [],
    shift: 'TBD',
    zone: 'UNASSIGNED',
    bio: '',
    active: false,
  });
  return created;
}

gatewayRouter.get(
  '/session',
  asyncHandler(async (req, res) => {
    await bootstrapSupabaseStore();
    const [gatewaySess, partSess, volSess, adminSess] = await Promise.all([
      getSessionFromCookie(req, 'gateway'),
      getSessionFromCookie(req, 'participant'),
      getSessionFromCookie(req, 'volunteer'),
      getSessionFromCookie(req, 'admin'),
    ]);

    let adminMustChangePassword = false;
    if (adminSess?.userId) {
      const adm = await sbSelectSingle<DbUserRow>(
        'users',
        `user_id=eq.${adminSess.userId}&role=eq.admin&select=must_change_password`
      );
      adminMustChangePassword = Boolean(adm?.must_change_password);
    }

    res.json({
      gateway: Boolean(gatewaySess),
      participant: Boolean(partSess?.userId),
      volunteer: Boolean(volSess?.userId),
      admin: Boolean(adminSess?.userId),
      adminMustChangePassword,
    });
  })
);

gatewayRouter.get('/gateway/config', (_req, res) => {
  res.json({
    googleClientId: env.googleClientId,
    googleEnabled: Boolean(env.googleClientId),
  });
});

gatewayRouter.get(
  '/gateway/session',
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
            await createRoleSession(
              res,
              'gateway',
              gatewaySubjectForUser(volunteer),
              volunteer.user_id
            );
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

gatewayRouter.post(
  '/gateway/signup',
  asyncHandler(async (req, res) => {
    if (
      !consumeLimiter(signupBurstLimiter, req, res, {
        message: 'Signup burst detected. Slow down.',
      }) ||
      !consumeLimiter(signupLimiter, req, res, {
        message: 'Too many account creation attempts.',
      })
    ) {
      return;
    }

    const { email, password, acceptedTerms, portalRole, website, hp_field } = req.body ?? {};
    if (website || hp_field) {
      res.status(400).json({ error: 'Invalid signup submission.' });
      return;
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const selectedRole = portalRole === 'volunteer' ? 'volunteer' : 'participant';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (isDisposableEmail(cleanEmail)) {
      res.status(400).json({ error: 'Disposable email addresses are not allowed.' });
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
        sseHub.broadcastGlobalSync('volunteers');
        res.status(201).json(sessionPayload);
        return;
      }

      const gatewayCode = `GW-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const nowIso = new Date().toISOString();
      const [created] = await sbInsert<DbGatewayAccountRow>('gateway_accounts', {
        gateway_code: gatewayCode,
        email: cleanEmail,
        provider: 'local',
        password_hash: await hashPasswordArgon2id(cleanPass),
        accepted_terms_at: nowIso,
        last_login_at: nowIso,
      });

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

gatewayRouter.post(
  '/gateway/login',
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
      const matchedUser = await findUserByIdentifier(cleanIdentifier);
      if (matchedUser) {
        const valid =
          matchedUser.password_hash &&
          (await verifyPasswordArgon2id(cleanPass, matchedUser.password_hash));
        if (!valid) {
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
      const validGatewayPass =
        account?.password_hash && (await verifyPasswordArgon2id(cleanPass, account.password_hash));
      if (!account || !validGatewayPass) {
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

gatewayRouter.post(
  '/gateway/google',
  asyncHandler(async (req, res) => {
    const rateCheck = gatewayLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({ error: `Too many requests. Retry in ${rateCheck.retryAfterSec}s.` });
      return;
    }

    if (!env.googleClientId) {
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
      const verified = await verifyGoogleIdToken(credential, env.googleClientId);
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

      const matchedUser = await findUserByIdentifier(verified.email);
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
        sseHub.broadcastGlobalSync('volunteers');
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

gatewayRouter.post(
  '/gateway/logout',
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
