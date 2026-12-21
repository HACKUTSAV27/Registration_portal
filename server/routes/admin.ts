import crypto from 'node:crypto';
import { Router } from 'express';
import {
  deleteAvatarObject,
  sbDelete,
  sbInsert,
  sbSelect,
  sbSelectSingle,
  sbUpdate,
} from '../data/supabaseClient.js';
import {
  bootstrapSupabaseStore,
  buildAdminDashboardPayload,
  type DbAnnouncementRow,
  type DbContactMessageRow,
  type DbEventTimerRow,
  type DbParticipantRequestRow,
  type DbPaymentRow,
  type DbScheduleRow,
  type DbTeamMemberRow,
  type DbTeamRow,
  type DbUserRow,
  findTeamByCodeOrId,
  findUserByIdentifier,
  fullNameOf,
  getCachedScheduleRows,
  getEventConfig,
  getLiveEventTimer,
  invalidateAnnouncementsCache,
  invalidateConfigCache,
  invalidateScheduleCache,
  invalidateTimerCache,
  mapUiPaymentStatusToDb,
  sanitizeAdmin,
  splitFullName,
} from '../data/supabaseStore.js';
import { asyncHandler } from '../lib/errors.js';
import { sseHub } from '../lib/sse.js';
import {
  adminLoginLimiter,
  passwordChangeLimiter,
} from '../middleware/security.js';
import {
  clearRoleSession,
  createRoleSession,
  getSessionFromCookie,
  logAuthAttempt,
  requireAdminAuth,
  revokeUserRoleSessions,
} from '../middleware/session.js';
import { hashPasswordArgon2id, verifyPasswordArgon2id } from '../security/auth.js';

export const adminRouter = Router();

const paramStr = (val: string | string[] | undefined): string =>
  (Array.isArray(val) ? val[0] : val) ?? '';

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

function escapeCsvCell(raw: unknown): string {
  const s = String(raw ?? '');
  // Neutralize CSV formula injection (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

adminRouter.post(
  '/admin/login',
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
    const matched = await findUserByIdentifier(cleanUser);
    const admin = matched?.role === 'admin' ? matched : null;

    const valid =
      admin?.password_hash && (await verifyPasswordArgon2id(String(password), admin.password_hash));
    if (!admin || !valid) {
      adminLoginLimiter.recordFailure(req);
      await logAuthAttempt(admin?.user_id ?? null, cleanUser, 'login_failed', req);
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    adminLoginLimiter.reset(req);
    const [updated] = await sbUpdate<DbUserRow>('users', `user_id=eq.${admin.user_id}`, {
      last_login_at: new Date().toISOString(),
    });
    const subjectId = admin.username || 'admin';
    await createRoleSession(res, 'admin', subjectId, admin.user_id);
    await createRoleSession(res, 'gateway', subjectId, admin.user_id);
    await logAuthAttempt(admin.user_id, cleanUser, 'success', req);

    res.json({
      authenticated: true,
      mustChangePassword: Boolean(updated.must_change_password),
      admin: sanitizeAdmin(updated),
    });
  })
);

adminRouter.post(
  '/admin/logout',
  asyncHandler(async (req, res) => {
    await Promise.all([
      clearRoleSession(req, res, 'admin'),
      clearRoleSession(req, res, 'gateway'),
    ]);
    res.json({ authenticated: false });
  })
);

adminRouter.get(
  '/admin/me',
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

adminRouter.post(
  '/admin/change-password',
  asyncHandler(async (req, res) => {
    const rateCheck = passwordChangeLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({
        error: `Too many password attempts. Retry in ${rateCheck.retryAfterSec}s.`,
      });
      return;
    }

    const admin = await requireAdminAuth(req, res, false);
    if (!admin) return;

    const { currentPassword, newPassword } = req.body ?? {};
    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required.' });
      return;
    }

    const currentValid =
      admin.password_hash &&
      (await verifyPasswordArgon2id(String(currentPassword), admin.password_hash));
    if (!currentValid) {
      passwordChangeLimiter.recordFailure(req);
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextPass = String(newPassword);
    if (nextPass.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters long.' });
      return;
    }

    if (admin.password_hash && (await verifyPasswordArgon2id(nextPass, admin.password_hash))) {
      res.status(400).json({
        error: 'New password must be different from the current initial password.',
      });
      return;
    }

    passwordChangeLimiter.reset(req);
    const nextHash = await hashPasswordArgon2id(nextPass);
    const [updated] = await sbUpdate<DbUserRow>('users', `user_id=eq.${admin.user_id}`, {
      password_hash: nextHash,
      must_change_password: false,
    });

    res.json({
      ok: true,
      mustChangePassword: false,
      admin: sanitizeAdmin(updated),
    });
  })
);

adminRouter.get(
  '/admin/dashboard',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;
    res.json(await buildAdminDashboardPayload());
  })
);

adminRouter.get(
  '/admin/export/participants.csv',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const dash = await buildAdminDashboardPayload();
    const header = [
      'Participant ID',
      'Name',
      'Email',
      'Phone',
      'College',
      'Branch',
      'Team ID',
      'Team Name',
      'Registration Status',
      'Payment Status',
      'Check-In Status',
    ].join(',');

    const lines = dash.participants.map((p) =>
      [
        p.id,
        p.name,
        p.email,
        p.phone,
        p.college,
        p.branch,
        p.teamId,
        p.teamName,
        p.registrationStatus,
        p.paymentStatus,
        p.checkInStatus,
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="hackutsav27-participants.csv"');
    res.setHeader('Cache-Control', 'no-store');
    res.send([header, ...lines].join('\r\n'));
  })
);

adminRouter.patch(
  '/admin/event-config',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const current = await getEventConfig();
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};

    const cleanStr = (val: unknown, maxLen: number): string | null => {
      if (typeof val !== 'string') return null;
      return val.trim().slice(0, maxLen);
    };

    if (body.eventName !== undefined) {
      const v = cleanStr(body.eventName, 80);
      if (!v) {
        res.status(400).json({ error: 'Event name cannot be empty.' });
        return;
      }
      patch.event_name = v;
    }
    if (body.tagline !== undefined) {
      const v = cleanStr(body.tagline, 120);
      if (v === null) {
        res.status(400).json({ error: 'Invalid tagline.' });
        return;
      }
      patch.tagline = v;
    }
    if (body.timezone !== undefined) {
      const v = cleanStr(body.timezone, 64);
      if (!v) {
        res.status(400).json({ error: 'Timezone cannot be empty.' });
        return;
      }
      patch.timezone = v;
    }
    if (body.prizeHighlight !== undefined) {
      const v = cleanStr(body.prizeHighlight, 100);
      if (!v) {
        res.status(400).json({ error: 'Prize highlight cannot be empty.' });
        return;
      }
      patch.prize_highlight = v;
    }
    if (body.venue !== undefined) {
      const v = cleanStr(body.venue, 300);
      if (!v) {
        res.status(400).json({ error: 'Venue cannot be empty.' });
        return;
      }
      patch.venue = v;
    }
    if (body.upiId !== undefined) {
      const v = cleanStr(body.upiId, 120);
      if (!v) {
        res.status(400).json({ error: 'UPI ID cannot be empty.' });
        return;
      }
      patch.upi_id = v;
    }
    if (body.feePerTeam !== undefined) {
      const fee = Number(body.feePerTeam);
      if (!Number.isFinite(fee) || !Number.isInteger(fee) || fee < 0 || fee > 100000) {
        res.status(400).json({ error: 'Fee per team must be a whole number between 0 and 100000.' });
        return;
      }
      patch.fee_per_team = fee;
    }

    const parseIsoField = (raw: unknown, label: string): string | null => {
      if (typeof raw !== 'string' || !raw.trim()) return null;
      const ms = Date.parse(raw.trim());
      if (!Number.isFinite(ms)) {
        res.status(400).json({ error: `Invalid date/time for ${label}.` });
        return null;
      }
      return raw.trim();
    };

    let nextOpenIso = current.config.registrationOpenISO;
    let nextCloseIso = current.config.registrationCloseISO;

    if (body.registrationOpenISO !== undefined) {
      const parsed = parseIsoField(body.registrationOpenISO, 'Registration Open');
      if (!parsed) return;
      patch.registration_open_iso = parsed;
      nextOpenIso = parsed;
    }
    if (body.registrationCloseISO !== undefined) {
      const parsed = parseIsoField(body.registrationCloseISO, 'Registration Close');
      if (!parsed) return;
      patch.registration_close_iso = parsed;
      nextCloseIso = parsed;
    }
    if (Date.parse(nextCloseIso) < Date.parse(nextOpenIso)) {
      res.status(400).json({ error: 'Registration Close date must be after Registration Open date.' });
      return;
    }
    if (body.hackathonStartISO !== undefined) {
      const parsed = parseIsoField(body.hackathonStartISO, 'Hackathon Start');
      if (!parsed) return;
      patch.hackathon_start_iso = parsed;
    }

    if (body.organizers !== undefined) {
      if (!Array.isArray(body.organizers) || body.organizers.length > 12) {
        res.status(400).json({ error: 'Organizers must be a list of up to 12 contacts.' });
        return;
      }
      const sanitized = body.organizers
        .map((item: unknown) => {
          const obj = (item ?? {}) as Record<string, unknown>;
          return {
            name: String(obj.name ?? '').trim().slice(0, 80),
            role: String(obj.role ?? '').trim().slice(0, 80),
            phone: String(obj.phone ?? '').trim().slice(0, 40),
            email: String(obj.email ?? '').trim().slice(0, 120),
            availability: String(obj.availability ?? '').trim().slice(0, 80),
          };
        })
        .filter((o: { name: string }) => o.name.length > 0);
      patch.organizers = sanitized;
    }

    if (Object.keys(patch).length > 0) {
      await sbUpdate('event_config', 'id=eq.1', patch);
      invalidateConfigCache();
      sseHub.broadcastGlobalSync('event_config');
    }

    res.json(await buildAdminDashboardPayload());
  })
);

adminRouter.patch(
  '/admin/profile',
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
    if (typeof email === 'string' && email.trim()) patch.email = email.trim().toLowerCase();
    if (typeof phone === 'string' && phone.trim()) patch.contact_number = phone.trim();

    const [updated] =
      Object.keys(patch).length > 0
        ? await sbUpdate<DbUserRow>('users', `user_id=eq.${admin.user_id}`, patch)
        : [admin];

    res.json({ admin: sanitizeAdmin(updated) });
  })
);

// ---------------- CENTRALIZED SHARED TIMER CONTROL ----------------

adminRouter.post(
  '/admin/timer/start',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    invalidateTimerCache();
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

    invalidateTimerCache();
    const snap = await getLiveEventTimer();
    sseHub.broadcastTimer(snap);
    res.json({ eventTimer: snap });
  })
);

adminRouter.post(
  '/admin/timer/stop',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    invalidateTimerCache();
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

    invalidateTimerCache();
    const snap = await getLiveEventTimer();
    sseHub.broadcastTimer(snap);
    res.json({ eventTimer: snap });
  })
);

adminRouter.post(
  '/admin/timer/resume',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    invalidateTimerCache();
    const live = await getLiveEventTimer();
    if (live.remainingSecondsAtUpdate <= 0) {
      res.status(400).json({
        error: 'Timer has 0 seconds remaining. Reset or change duration first.',
      });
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

    invalidateTimerCache();
    const snap = await getLiveEventTimer();
    sseHub.broadcastTimer(snap);
    res.json({ eventTimer: snap });
  })
);

adminRouter.post(
  '/admin/timer/reset',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    invalidateTimerCache();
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

    invalidateTimerCache();
    const snap = await getLiveEventTimer();
    sseHub.broadcastTimer(snap);
    res.json({ eventTimer: snap });
  })
);

adminRouter.post(
  '/admin/timer/duration',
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

    invalidateTimerCache();
    const snap = await getLiveEventTimer();
    sseHub.broadcastTimer(snap);
    res.json({ eventTimer: snap });
  })
);

// ---------------- ADMIN TEAMS, PARTICIPANTS & PAYMENTS ----------------

adminRouter.patch(
  '/admin/teams/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const team = await findTeamByCodeOrId(paramStr(req.params.id));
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

    sseHub.broadcastGlobalSync('teams');
    res.json(await buildAdminDashboardPayload());
  })
);

adminRouter.patch(
  '/admin/participants/:id',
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

    sseHub.broadcastGlobalSync('participants');
    res.json(await buildAdminDashboardPayload());
  })
);

adminRouter.delete(
  '/admin/participants/:id',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const targetId = paramStr(req.params.id).trim();
    if (!targetId) {
      res.status(400).json({ error: 'Participant ID is required.' });
      return;
    }

    const invMatch = targetId.match(/^INV-(\d+)$/i);
    if (invMatch) {
      const deletedInv = await sbDelete<DbTeamMemberRow>(
        'team_members',
        `team_member_id=eq.${invMatch[1]}&user_id=is.null`
      );
      if (deletedInv.length === 0) {
        res.status(404).json({ error: 'Participant invite record not found.' });
        return;
      }
      sseHub.broadcastGlobalSync('participants');
      sseHub.broadcastGlobalSync('teams');
      res.json(await buildAdminDashboardPayload());
      return;
    }

    const user = await sbSelectSingle<DbUserRow>(
      'users',
      `participant_code=eq.${encodeURIComponent(targetId)}&role=eq.participant&select=*`
    );
    if (!user) {
      res.status(404).json({ error: 'Participant not found.' });
      return;
    }

    await Promise.all([
      revokeUserRoleSessions('participant', user.user_id),
      revokeUserRoleSessions('gateway', user.user_id),
    ]);

    if (user.avatar_storage_path) {
      await deleteAvatarObject(user.avatar_storage_path).catch(() => {});
    }

    // Handle team leadership or roster cleanup before deleting user row
    const [ledTeams, memberships] = await Promise.all([
      sbSelect<DbTeamRow>('teams', `team_leader_id=eq.${user.user_id}&select=*`),
      sbSelect<DbTeamMemberRow>('team_members', `user_id=eq.${user.user_id}&select=*`),
    ]);

    for (const team of ledTeams) {
      const remaining = await sbSelect<DbTeamMemberRow>(
        'team_members',
        `team_id=eq.${team.team_id}&user_id=neq.${user.user_id}&select=*&order=team_member_id.asc`
      );
      const nextLeader =
        remaining.find((m) => m.user_id !== null && m.invite_status === 'accepted') ??
        remaining.find((m) => m.user_id !== null);
      if (nextLeader && nextLeader.user_id) {
        await sbUpdate('teams', `team_id=eq.${team.team_id}`, {
          team_leader_id: nextLeader.user_id,
          team_size: Math.max(
            1,
            remaining.filter((m) => m.invite_status === 'accepted').length
          ),
        });
        await sbUpdate('team_members', `team_member_id=eq.${nextLeader.team_member_id}`, {
          is_leader: true,
          invite_status: 'accepted',
        });
      } else {
        await sbDelete('team_members', `team_id=eq.${team.team_id}`).catch(() => {});
        await sbDelete('tickets', `team_id=eq.${team.team_id}`).catch(() => {});
        await sbDelete('payments', `team_id=eq.${team.team_id}`).catch(() => {});
        await sbDelete('participant_requests', `team_id=eq.${team.team_id}`).catch(() => {});
        await sbDelete('teams', `team_id=eq.${team.team_id}`);
      }
    }

    const impactedTeamIds = [
      ...new Set(
        memberships
          .map((m) => m.team_id)
          .filter((tid) => !ledTeams.some((lt) => lt.team_id === tid))
      ),
    ];

    await Promise.all([
      sbDelete('team_members', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('tickets', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('meal_redemptions', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('user_schedule_bookmarks', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('user_meal_preferences', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('user_announcement_reads', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('contact_messages', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('participant_requests', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('auth_login_logs', `user_id=eq.${user.user_id}`).catch(() => {}),
      sbDelete('user_sessions', `user_id=eq.${user.user_id}`).catch(() => {}),
    ]);

    for (const tid of impactedTeamIds) {
      const left = await sbSelect<DbTeamMemberRow>(
        'team_members',
        `team_id=eq.${tid}&invite_status=eq.accepted&select=team_member_id`
      );
      await sbUpdate('teams', `team_id=eq.${tid}`, { team_size: Math.max(1, left.length) }).catch(
        () => {}
      );
    }

    await sbDelete('users', `user_id=eq.${user.user_id}`);
    await sbDelete('gateway_accounts', `email=eq.${encodeURIComponent(user.email.toLowerCase())}`).catch(
      () => {}
    );

    sseHub.broadcastGlobalSync('participants');
    sseHub.broadcastGlobalSync('teams');
    res.json(await buildAdminDashboardPayload());
  })
);

adminRouter.patch(
  '/admin/payments/:id',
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
      res.status(400).json({
        error: 'Verification evidence/audit note is required (min 5 chars).',
      });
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

    await sbUpdate<DbTeamRow>('teams', `team_id=eq.${payment.team_id}`, {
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

    sseHub.broadcastGlobalSync('payments');
    res.json(await buildAdminDashboardPayload());
  })
);

// ---------------- ADMIN SCHEDULE, REQUESTS, CONTACTS, ANNOUNCEMENTS ----------------

adminRouter.post(
  '/admin/schedule',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const { day, dateLabel, time, endTime, title, description, venue, category, progress } =
      req.body ?? {};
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

    invalidateScheduleCache();
    const all = await getCachedScheduleRows();
    sseHub.broadcastGlobalSync('schedule');
    res.status(201).json({ schedule: all.map(mapScheduleRow) });
  })
);

adminRouter.patch(
  '/admin/schedule/:id',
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
    if (typeof body.day === 'string' && body.day.trim()) {
      patch.day_label = body.day.trim().toUpperCase();
    }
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
      invalidateScheduleCache();
    }

    const all = await getCachedScheduleRows();
    sseHub.broadcastGlobalSync('schedule');
    res.json({ schedule: all.map(mapScheduleRow) });
  })
);

adminRouter.delete(
  '/admin/schedule/:id',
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

    invalidateScheduleCache();
    const all = await getCachedScheduleRows();
    sseHub.broadcastGlobalSync('schedule');
    res.json({ schedule: all.map(mapScheduleRow) });
  })
);

adminRouter.patch(
  '/admin/requests/:id',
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
    sseHub.broadcastGlobalSync('requests');
    res.json({ requests: dash.requests });
  })
);

adminRouter.patch(
  '/admin/contacts/:id',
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
    sseHub.broadcastGlobalSync('contacts');
    res.json({ contactMessages: dash.contactMessages });
  })
);

adminRouter.post(
  '/admin/announcements',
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

    invalidateAnnouncementsCache();
    const dash = await buildAdminDashboardPayload();
    sseHub.broadcastGlobalSync('announcements');
    res.status(201).json({ announcements: dash.announcements });
  })
);

adminRouter.patch(
  '/admin/announcements/:id',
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
    if (priority === 'critical' || priority === 'normal' || priority === 'update') {
      patch.priority = priority;
    }
    if (typeof category === 'string' && category.trim()) patch.category = category.trim().toUpperCase();

    if (Object.keys(patch).length > 0) {
      await sbUpdate('announcements', `id=eq.${existing.id}`, patch);
      invalidateAnnouncementsCache();
    }

    const dash = await buildAdminDashboardPayload();
    sseHub.broadcastGlobalSync('announcements');
    res.json({ announcements: dash.announcements });
  })
);

adminRouter.delete(
  '/admin/announcements/:id',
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

    invalidateAnnouncementsCache();
    const dash = await buildAdminDashboardPayload();
    sseHub.broadcastGlobalSync('announcements');
    res.json({ announcements: dash.announcements });
  })
);

// ---------------- ADMIN VOLUNTEER MANAGEMENT (SINGLE ADMIN ENFORCED) ----------------

adminRouter.post(
  '/admin/volunteers',
  asyncHandler(async (req, res) => {
    const admin = await requireAdminAuth(req, res, true);
    if (!admin) return;

    const { username, password, name, role, email, phone, responsibilities, shift, zone, userRole } =
      req.body ?? {};
    if (
      String(userRole || '').toLowerCase() === 'admin' ||
      String(role || '').trim().toLowerCase() === 'admin'
    ) {
      res.status(403).json({
        error: 'Only one administrator account is permitted in HACKUTSAV 27.',
      });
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
    const passwordHash = await hashPasswordArgon2id(String(password));

    await sbInsert('users', {
      role: 'volunteer',
      first_name: firstName,
      last_name: lastName,
      email: cleanEmail,
      contact_number: String(phone || '+91 98000 00000').trim(),
      participant_code: vCode,
      username: uname,
      password_hash: passwordHash,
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
    sseHub.broadcastGlobalSync('volunteers');
    res.status(201).json({ volunteers: dash.volunteers });
  })
);

adminRouter.patch(
  '/admin/volunteers/:id',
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

    const { name, role, email, phone, responsibilities, shift, zone, active, action, userRole } =
      req.body ?? {};
    if (
      String(userRole || '').toLowerCase() === 'admin' ||
      String(role || '').trim().toLowerCase() === 'admin'
    ) {
      res.status(403).json({
        error: 'Only one administrator account is permitted. Volunteers cannot be promoted to Admin.',
      });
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
      action === 'promote'
        ? true
        : action === 'demote'
        ? false
        : typeof active === 'boolean'
        ? active
        : undefined;

    if (typeof targetActive === 'boolean') {
      patch.active = targetActive;
      if (!targetActive) {
        if (!patch.display_role) {
          patch.display_role = 'DEMOTED VOLUNTEER';
        }
        await revokeUserRoleSessions('volunteer', vol.user_id);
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
    sseHub.broadcastGlobalSync('volunteers');
    res.json({ volunteers: dash.volunteers });
  })
);

adminRouter.delete(
  '/admin/volunteers/:id',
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

    await Promise.all([
      revokeUserRoleSessions('volunteer', vol.user_id),
      revokeUserRoleSessions('gateway', vol.user_id),
    ]);

    if (vol.avatar_storage_path) {
      await deleteAvatarObject(vol.avatar_storage_path).catch(() => {});
    }

    await Promise.all([
      sbUpdate('meal_redemptions', `scanned_by_volunteer_id=eq.${vol.user_id}`, {
        scanned_by_volunteer_id: null,
      }).catch(() => {}),
      sbDelete('auth_login_logs', `user_id=eq.${vol.user_id}`).catch(() => {}),
      sbDelete('user_sessions', `user_id=eq.${vol.user_id}`).catch(() => {}),
    ]);

    await sbDelete('users', `user_id=eq.${vol.user_id}`);
    await sbDelete('gateway_accounts', `email=eq.${encodeURIComponent(vol.email.toLowerCase())}`).catch(
      () => {}
    );

    const dash = await buildAdminDashboardPayload();
    sseHub.broadcastGlobalSync('volunteers');
    res.json({ volunteers: dash.volunteers });
  })
);
