import { Router } from 'express';
import {
  deleteAvatarObject,
  sbInsert,
  sbSelect,
  sbSelectSingle,
  sbUpdate,
  SupabaseError,
} from '../data/supabaseClient.js';
import {
  bootstrapSupabaseStore,
  buildVolunteerDashboardPayload,
  type DbMealSlotRow,
  type DbPaymentRow,
  type DbTeamMemberRow,
  type DbTeamRow,
  type DbTicketRow,
  type DbUserRow,
  findUserByIdentifier,
  fullNameOf,
  getCachedMealSlotRows,
  isTeamPaymentVerified,
  participantCodeOf,
  resolveAvatarUrl,
  resolveTeamPaymentStatus,
  sanitizeVolunteer,
  splitFullName,
  teamCodeOf,
} from '../data/supabaseStore.js';
import { asyncHandler } from '../lib/errors.js';
import {
  checkinLimiter,
  uploadLimiter,
  volunteerLoginLimiter,
} from '../middleware/security.js';
import {
  clearRoleSession,
  createRoleSession,
  logAuthAttempt,
  requireVolunteerAuth,
} from '../middleware/session.js';
import {
  verifyPasswordArgon2id,
  verifyTicketQrPayload,
} from '../security/auth.js';
import { avatarRawParser, saveAvatarForUser } from '../services/avatarService.js';

export const volunteerRouter = Router();

volunteerRouter.post(
  '/volunteer/login',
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
    const matched = await findUserByIdentifier(normalized);

    if (matched && matched.role !== 'volunteer') {
      const validOther =
        matched.password_hash &&
        (await verifyPasswordArgon2id(String(password), matched.password_hash));
      if (validOther) {
        const portalPath = matched.role === 'admin' ? '/admin/login' : '/participant/login';
        const roleLabel = matched.role === 'admin' ? 'Administrator' : 'Participant';
        res.status(403).json({
          error: `This is a ${roleLabel} account. Please sign in at ${portalPath}.`,
        });
        return;
      }
    }

    const validVolunteer =
      matched &&
      matched.role === 'volunteer' &&
      matched.password_hash &&
      (await verifyPasswordArgon2id(String(password), matched.password_hash));

    if (!validVolunteer) {
      volunteerLoginLimiter.recordFailure(req);
      await logAuthAttempt(matched?.user_id ?? null, normalized, 'login_failed', req);
      res.status(401).json({ error: 'Unauthorized volunteer email or invalid password.' });
      return;
    }

    if (!matched.active) {
      res.status(403).json({
        error: 'Your HACKCREW volunteer account is currently restricted to the landing page.',
      });
      return;
    }

    volunteerLoginLimiter.reset(req);
    await sbUpdate('users', `user_id=eq.${matched.user_id}`, {
      last_login_at: new Date().toISOString(),
    });
    const code = participantCodeOf(matched);
    await createRoleSession(res, 'volunteer', code, matched.user_id);
    await createRoleSession(res, 'gateway', code, matched.user_id);
    await logAuthAttempt(matched.user_id, normalized, 'success', req);

    res.json({
      authenticated: true,
      dashboard: await buildVolunteerDashboardPayload(matched.user_id),
    });
  })
);

volunteerRouter.post(
  '/volunteer/logout',
  asyncHandler(async (req, res) => {
    await Promise.all([
      clearRoleSession(req, res, 'volunteer'),
      clearRoleSession(req, res, 'gateway'),
    ]);
    res.json({ authenticated: false });
  })
);

volunteerRouter.get(
  '/volunteer/dashboard',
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

volunteerRouter.patch(
  '/volunteer/profile',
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
      res.status(403).json({
        error: 'Forbidden: volunteers cannot modify their role or permissions.',
      });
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

    res.json({ volunteer: sanitizeVolunteer(updated) });
  })
);

volunteerRouter.post(
  '/volunteer/avatar',
  avatarRawParser,
  asyncHandler(async (req, res) => {
    const rateCheck = uploadLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({
        error: `Too many upload attempts. Retry in ${rateCheck.retryAfterSec}s.`,
      });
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
    res.json({ volunteer: sanitizeVolunteer(updated) });
  })
);

volunteerRouter.delete(
  '/volunteer/avatar',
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
    res.json({ volunteer: sanitizeVolunteer(updated) });
  })
);

// ============================================================================
// EXPANDABLE CHECK-IN & MEAL SCANNER ENDPOINTS (HIGH-THROUGHPUT QR OPS)
// ============================================================================

async function resolveParticipantFromScan(qrPayload?: string, participantId?: string) {
  let targetCode = String(participantId || '').trim();
  let scannedTicketCode: string | undefined;
  if (qrPayload && typeof qrPayload === 'string') {
    const verified = verifyTicketQrPayload(qrPayload);
    if (!verified.valid || !verified.participantId) {
      return { error: { status: 400, message: 'Invalid or tampered QR pass signature.' } };
    }
    targetCode = verified.participantId;
    scannedTicketCode = verified.ticketCode;
  }
  if (!targetCode) {
    return { error: { status: 400, message: 'Participant ID or QR payload is required.' } };
  }

  const user = await sbSelectSingle<DbUserRow>(
    'users',
    `participant_code=eq.${encodeURIComponent(targetCode.toUpperCase())}&role=eq.participant&select=*`
  );
  if (!user) {
    return { error: { status: 404, message: `Participant "${targetCode}" not found.` } };
  }

  const [ticket, team, memberRec] = await Promise.all([
    sbSelectSingle<DbTicketRow>('tickets', `user_id=eq.${user.user_id}&select=*`),
    sbSelectSingle<DbTeamRow>('teams', `team_leader_id=eq.${user.user_id}&select=*`),
    sbSelectSingle<DbTeamMemberRow>('team_members', `user_id=eq.${user.user_id}&select=team_id`),
  ]);
  if (scannedTicketCode && ticket && ticket.unique_code !== scannedTicketCode) {
    return {
      error: {
        status: 400,
        message: `QR ticket code "${scannedTicketCode}" does not match active pass.`,
      },
    };
  }
  const fallbackTeamId = ticket?.team_id ?? memberRec?.team_id ?? null;
  const resolvedTeam =
    team ??
    (fallbackTeamId
      ? await sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${fallbackTeamId}&select=*`)
      : null);

  const latestPay = resolvedTeam
    ? await sbSelectSingle<DbPaymentRow>(
        'payments',
        `team_id=eq.${resolvedTeam.team_id}&select=*&order=payment_id.desc`
      )
    : null;
  const paymentVerified = isTeamPaymentVerified(resolvedTeam, latestPay);

  return {
    user,
    ticket,
    team: resolvedTeam,
    latestPay,
    paymentVerified,
  };
}

volunteerRouter.post(
  '/checkin/inspect',
  checkinLimiter.middleware('Too many scan inspections.'),
  asyncHandler(async (req, res) => {
    const volunteer = await requireVolunteerAuth(req, res);
    if (!volunteer) return;

    const { qrPayload, participantId } = req.body ?? {};
    const resolved = await resolveParticipantFromScan(qrPayload, participantId);
    if ('error' in resolved && resolved.error) {
      res.status(resolved.error.status).json({ error: resolved.error.message });
      return;
    }

    const { user, ticket, team, latestPay, paymentVerified } = resolved as {
      user: DbUserRow;
      ticket: DbTicketRow | null;
      team: DbTeamRow | null;
      latestPay: DbPaymentRow | null;
      paymentVerified: boolean;
    };
    const [mealSlots, mealPrefs, redemptions] = await Promise.all([
      getCachedMealSlotRows(),
      sbSelect<{ meal_slot_id: number; confirmed: boolean }>(
        'user_meal_preferences',
        `user_id=eq.${user.user_id}&select=meal_slot_id,confirmed`
      ),
      sbSelect<{ meal_slot_id: number; redeemed_at: string }>(
        'meal_redemptions',
        `user_id=eq.${user.user_id}&select=meal_slot_id,redeemed_at`
      ),
    ]);

    const prefMap = new Map(mealPrefs.map((p) => [p.meal_slot_id, Boolean(p.confirmed)]));
    const redemptionMap = new Map(redemptions.map((r) => [r.meal_slot_id, r.redeemed_at]));

    const meals = mealSlots.map((slot) => {
      const redeemedAt = redemptionMap.get(slot.meal_slot_id) ?? null;
      return {
        id: slot.slot_code || `FOOD-${slot.meal_slot_id}`,
        mealSlotId: slot.meal_slot_id,
        day: slot.day_label,
        mealType: slot.meal_type,
        time: slot.time_label,
        venue: slot.venue,
        optedIn: prefMap.get(slot.meal_slot_id) ?? true,
        redeemed: redeemedAt !== null,
        redeemedAt,
      };
    });

    const checkedIn =
      ticket?.entry_status === 'checked_in' || user.check_in_status === 'Checked In';
    const notRevoked = ticket?.entry_status !== 'revoked';
    const readyForMeal = Boolean(paymentVerified && checkedIn && notRevoked);
    const uiPaymentStatus = resolveTeamPaymentStatus(team, latestPay);

    res.json({
      readyForMeal,
      participant: {
        id: participantCodeOf(user),
        name: fullNameOf(user),
        avatarUrl: resolveAvatarUrl(user),
        checkInStatus: user.check_in_status,
        dietaryPreference: user.dietary_preference,
        tShirtSize: user.t_shirt_size,
        college: user.college_name || '',
      },
      team: team
        ? {
            name: team.team_name,
            teamCode: teamCodeOf(team),
            tableNumber: team.table_number,
            registrationStatus: team.registration_status,
            paymentStatus: uiPaymentStatus,
          }
        : null,
      ticket:
        paymentVerified && ticket
          ? {
              ticketCode: ticket.unique_code,
              entryStatus: ticket.entry_status,
              checkedInAt: ticket.checked_in_at,
            }
          : null,
      meals,
      redemptions,
    });
  })
);

volunteerRouter.post(
  '/checkin/entry',
  checkinLimiter.middleware('Too many check-in requests.'),
  asyncHandler(async (req, res) => {
    const volunteer = await requireVolunteerAuth(req, res);
    if (!volunteer) return;

    const { qrPayload, participantId } = req.body ?? {};
    const resolved = await resolveParticipantFromScan(qrPayload, participantId);
    if ('error' in resolved && resolved.error) {
      res.status(resolved.error.status).json({ error: resolved.error.message });
      return;
    }

    const { user, ticket, paymentVerified } = resolved as {
      user: DbUserRow;
      ticket: DbTicketRow | null;
      paymentVerified: boolean;
    };
    if (!paymentVerified) {
      res.status(403).json({
        error: 'Entry check-in blocked: team payment has not been verified yet.',
      });
      return;
    }
    if (ticket?.entry_status === 'checked_in') {
      res.json({
        alreadyCheckedIn: true,
        checkedInAt: ticket.checked_in_at,
        participantId: participantCodeOf(user),
      });
      return;
    }

    const nowIso = new Date().toISOString();
    await Promise.all([
      sbUpdate('users', `user_id=eq.${user.user_id}`, { check_in_status: 'Checked In' }),
      sbUpdate('tickets', `user_id=eq.${user.user_id}`, {
        entry_status: 'checked_in',
        checked_in_at: nowIso,
      }),
    ]);

    res.json({
      alreadyCheckedIn: false,
      checkedInAt: nowIso,
      participantId: participantCodeOf(user),
      checkedInBy: participantCodeOf(volunteer),
    });
  })
);

volunteerRouter.post(
  '/checkin/meal',
  checkinLimiter.middleware('Too many meal scan requests.'),
  asyncHandler(async (req, res) => {
    const volunteer = await requireVolunteerAuth(req, res);
    if (!volunteer) return;

    const { qrPayload, participantId, mealSlotId } = req.body ?? {};
    if (!mealSlotId) {
      res.status(400).json({ error: 'mealSlotId is required.' });
      return;
    }

    const resolved = await resolveParticipantFromScan(qrPayload, participantId);
    if ('error' in resolved && resolved.error) {
      res.status(resolved.error.status).json({ error: resolved.error.message });
      return;
    }

    const { user, ticket, paymentVerified } = resolved as {
      user: DbUserRow;
      ticket: DbTicketRow | null;
      paymentVerified: boolean;
    };
    if (!paymentVerified) {
      res.status(403).json({
        error: 'Meal redemption blocked: team payment has not been verified yet.',
      });
      return;
    }
    if (user.check_in_status !== 'Checked In' && ticket?.entry_status !== 'checked_in') {
      res.status(409).json({
        error: 'Participant must complete Campus Entry Check-In before redeeming meals.',
      });
      return;
    }

    const slotParam = String(mealSlotId).trim();
    const numMatch = slotParam.match(/^(?:FOOD-)?(\d+)$/i);
    let slot = await sbSelectSingle<DbMealSlotRow>(
      'meal_slots',
      `slot_code=eq.${encodeURIComponent(slotParam)}&select=meal_slot_id`
    );
    if (!slot && numMatch) {
      slot = await sbSelectSingle<DbMealSlotRow>(
        'meal_slots',
        `meal_slot_id=eq.${numMatch[1]}&select=meal_slot_id`
      );
    }
    if (!slot) {
      res.status(404).json({ error: 'Meal slot not found.' });
      return;
    }

    try {
      await sbInsert('meal_redemptions', {
        user_id: user.user_id,
        meal_slot_id: slot.meal_slot_id,
        scanned_by_volunteer_id: volunteer.user_id,
      });
    } catch (err) {
      if (err instanceof SupabaseError && err.code === '23505') {
        res.status(409).json({
          error: 'Duplicate scan: meal already redeemed by this participant.',
        });
        return;
      }
      throw err;
    }

    res.status(201).json({
      redeemed: true,
      participantId: participantCodeOf(user),
      mealSlotId: slot.meal_slot_id,
      scannedBy: participantCodeOf(volunteer),
    });
  })
);
