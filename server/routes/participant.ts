import crypto from 'node:crypto';
import { type Request, type Response, Router } from 'express';
import {
  generateTicketQrDataUrl,
  generateTicketQrPngBuffer,
} from '../services/qrGenerator.js';
import {
  buildPaymentReceiptPdf,
  buildReceiptInputFromRecord,
} from '../../src/utils/pdfReceipt.js';
import { calculateTeamFee } from '../../src/utils/teamPricing.js';
import {
  deleteAvatarObject,
  downloadAvatarObject,
  sbDelete,
  sbInsert,
  sbSelect,
  sbSelectSingle,
  sbUpdate,
} from '../data/supabaseClient.js';
import {
  bootstrapSupabaseStore,
  buildParticipantDashboardPayload,
  buildTeamPaymentStatusPayload,
  buildTeamTicketsPayload,
  type DbAnnouncementRow,
  type DbContactMessageRow,
  type DbMealSlotRow,
  type DbParticipantRequestRow,
  type DbPaymentRow,
  type DbScheduleRow,
  type DbTeamMemberRow,
  type DbTeamRow,
  type DbUserRow,
  findTeamByCode,
  findTeamByCodeOrId,
  findUserByIdentifier,
  fullNameOf,
  generateUniqueTeamCode,
  getCachedAnnouncementRows,
  MAX_PENDING_JOIN_REQUESTS,
  MAX_TEAM_MEMBERS,
  participantCodeOf,
  resolveTeamMemberCap,
  splitFullName,
} from '../data/supabaseStore.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../lib/errors.js';
import {
  createRazorpayOrder,
  fetchRazorpayPayment,
  getRazorpayMode,
  isRazorpayConfigured,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../lib/razorpay.js';
import { sseHub } from '../lib/sse.js';
import { detectSpamText, isDisposableEmail, sanitizeHttpUrl } from '../lib/validation.js';
import {
  consumeLimiter,
  participantLoginLimiter,
  paymentSubmitLimiter,
  profileUpdateLimiter,
  razorpayOrderLimiter,
  registerLimiter,
  signupBurstLimiter,
  supportLimiter,
  teamActionLimiter,
  teamCreateLimiter,
  teamJoinLimiter,
  uploadLimiter,
} from '../middleware/security.js';
import {
  clearRoleSession,
  createRoleSession,
  getSessionFromCookie,
  isAdminRequest,
  logAuthAttempt,
  requireParticipantAuth,
} from '../middleware/session.js';
import {
  hashPasswordArgon2id,
  verifyPasswordArgon2id,
} from '../security/auth.js';
import { avatarRawParser, saveAvatarForUser } from '../services/avatarService.js';

export const participantRouter = Router();

const paramStr = (val: string | string[] | undefined): string =>
  (Array.isArray(val) ? val[0] : val) ?? '';

participantRouter.post(
  '/auth/register',
  asyncHandler(async (req, res) => {
    if (
      !consumeLimiter(signupBurstLimiter, req, res, {
        message: 'Registration burst detected. Slow down.',
      }) ||
      !consumeLimiter(registerLimiter, req, res, {
        message: 'Too many registration requests.',
      })
    ) {
      return;
    }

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
      website,
      hp_field,
    } = req.body ?? {};

    if (website || hp_field) {
      res.status(400).json({ error: 'Invalid registration submission.' });
      return;
    }

    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPass = String(password || '');
    const cleanPhone = String(phone || '').trim();
    const cleanCollege = String(college || '').trim();
    const cleanBranch = String(branch || 'Computer Science & Engineering').trim();
    const cleanYear = String(year || '3rd Year (B.Tech)').trim();

    if (!cleanName || cleanName.length < 2 || cleanName.length > 120) {
      res.status(400).json({ error: 'Full name is required (2–120 characters).' });
      return;
    }
    const nameSpam = detectSpamText(cleanName, { minLetters: 2 });
    if (nameSpam) {
      res.status(400).json({ error: `Full name rejected: ${nameSpam}` });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (isDisposableEmail(cleanEmail)) {
      res.status(400).json({ error: 'Disposable email addresses are not allowed.' });
      return;
    }
    if (cleanCollege) {
      const collegeSpam = detectSpamText(cleanCollege, { minLetters: 2 });
      if (collegeSpam) {
        res.status(400).json({ error: `College name rejected: ${collegeSpam}` });
        return;
      }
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

    let joinTeam: DbTeamRow | null = null;
    let matchingInvite: DbTeamMemberRow | null = null;
    const explicitCreateTeam = teamMode === 'create' && Boolean(String(teamName || '').trim());
    const explicitJoinTeam = teamMode === 'join' && Boolean(String(teamCode || '').trim());

    if (explicitJoinTeam) {
      const code = String(teamCode).trim().toUpperCase();
      joinTeam = await findTeamByCodeOrId(code);
      if (!joinTeam) {
        res.status(404).json({ error: `No registered team found with code "${code}".` });
        return;
      }
      const currentMembers = await sbSelect<DbTeamMemberRow>(
        'team_members',
        `team_id=eq.${joinTeam.team_id}&select=team_member_id,invited_email,user_id,invite_status`
      );
      matchingInvite =
        currentMembers.find(
          (m) => m.user_id === null && m.invited_email?.toLowerCase() === cleanEmail
        ) ?? null;

      if (!matchingInvite && joinTeam.payment_status === 'Verified') {
        res.status(403).json({
          error: 'Team roster is locked after payment verification. Contact Organizers for changes.',
        });
        return;
      }

      const teamCap = resolveTeamMemberCap(joinTeam);
      if (!matchingInvite && currentMembers.length >= teamCap) {
        res.status(400).json({
          error: `Team ${joinTeam.team_name} has already reached max capacity (${teamCap} members).`,
        });
        return;
      }
    } else if (explicitCreateTeam) {
      const cleanTeamName = String(teamName).trim().toUpperCase();
      const dupTeam = await sbSelectSingle<DbTeamRow>(
        'teams',
        `team_name=eq.${encodeURIComponent(cleanTeamName)}&select=team_id`
      );
      if (dupTeam) {
        res.status(409).json({
          error: `Team "${cleanTeamName}" already exists. Choose a different name or join it.`,
        });
        return;
      }
    }

    const pCode = `HU27-P-${crypto.randomInt(1000, 9999)}`;
    const { firstName, lastName } = splitFullName(cleanName);
    const passwordHash = await hashPasswordArgon2id(cleanPass);

    const [createdUser] = await sbInsert<DbUserRow>('users', {
      role: 'participant',
      first_name: firstName,
      last_name: lastName,
      email: cleanEmail,
      contact_number: cleanPhone || '+91 98000 00000',
      college_name: cleanCollege || 'Tech Institute',
      participant_code: pCode,
      password_hash: passwordHash,
      display_role: String(
        role || (explicitCreateTeam ? 'TEAM LEAD // BUILDER' : 'PARTICIPANT // BUILDER')
      )
        .trim()
        .toUpperCase(),
      branch: cleanBranch,
      academic_year: cleanYear,
      skills: ['Full-Stack', 'Innovation'],
      bio: 'Registered HackUtsav 27 participant.',
      check_in_status: 'Not Checked In',
      active: true,
    });

    if (joinTeam) {
      const teamCap = resolveTeamMemberCap(joinTeam);
      if (matchingInvite) {
        await sbUpdate('team_members', `team_member_id=eq.${matchingInvite.team_member_id}`, {
          user_id: createdUser.user_id,
          invite_status: 'accepted',
          joined_at: new Date().toISOString(),
          member_code: pCode,
          member_name: cleanName,
          member_role: String(role || matchingInvite.member_role || 'Core Developer').trim(),
          phone: cleanPhone || '+91 98000 00000',
          college: cleanCollege || 'Tech Institute',
          branch: cleanBranch,
        });
      } else {
        const [insertedMember] = await sbInsert<DbTeamMemberRow>('team_members', {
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
        const membersAfter = await sbSelect<DbTeamMemberRow>(
          'team_members',
          `team_id=eq.${joinTeam.team_id}&select=team_member_id`
        );
        if (membersAfter.length > teamCap) {
          if (insertedMember) {
            await sbDelete('team_members', `team_member_id=eq.${insertedMember.team_member_id}`).catch(
              () => {}
            );
          }
          await sbDelete('users', `user_id=eq.${createdUser.user_id}`).catch(() => {});
          res.status(409).json({
            error: `Team ${joinTeam.team_name} has already reached max capacity (${teamCap} members).`,
          });
          return;
        }
      }
      const membersNow = await sbSelect<DbTeamMemberRow>(
        'team_members',
        `team_id=eq.${joinTeam.team_id}&select=team_member_id`
      );
      await sbUpdate('teams', `team_id=eq.${joinTeam.team_id}`, { team_size: membersNow.length });
    } else if (explicitCreateTeam) {
      const cleanTeamName = String(teamName).trim().toUpperCase();
      const cleanDomain = String(domain || 'AI & AUTOMATION').trim().toUpperCase();
      const cleanProject = String(projectName || 'NEXT ERA BUILD').trim().toUpperCase();
      const newCode = await generateUniqueTeamCode(cleanTeamName);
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
        max_members: MAX_TEAM_MEMBERS,
      });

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

    // Active gate passes are issued only after team payment is Verified.
    await createRoleSession(res, 'participant', pCode, createdUser.user_id);
    await createRoleSession(res, 'gateway', pCode, createdUser.user_id);
    await logAuthAttempt(createdUser.user_id, cleanEmail, 'success', req);
    sseHub.broadcastGlobalSync('teams');

    const dashboard = await buildParticipantDashboardPayload(createdUser.user_id);
    res.status(201).json({ authenticated: true, dashboard });
  })
);

participantRouter.post(
  '/auth/login',
  asyncHandler(async (req, res) => {
    const rateCheck = participantLoginLimiter.check(req);
    if (!rateCheck.allowed) {
      res.status(429).json({
        error: `Too many login attempts. Retry in ${rateCheck.retryAfterSec}s.`,
      });
      return;
    }

    await bootstrapSupabaseStore();
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email address and password are required.' });
      return;
    }

    const normalized = String(email).trim().toLowerCase();
    const matched = await findUserByIdentifier(normalized);

    if (matched && matched.role !== 'participant') {
      const validOther =
        matched.password_hash && (await verifyPasswordArgon2id(String(password), matched.password_hash));
      if (validOther) {
        const portalPath = matched.role === 'admin' ? '/admin/login' : '/volunteer/login';
        const roleLabel = matched.role === 'admin' ? 'Administrator' : 'HACKCREW Volunteer';
        res.status(403).json({
          error: `This is a ${roleLabel} account. Please sign in at ${portalPath}.`,
        });
        return;
      }
    }

    const validParticipant =
      matched &&
      matched.role === 'participant' &&
      matched.password_hash &&
      (await verifyPasswordArgon2id(String(password), matched.password_hash));

    if (!validParticipant) {
      participantLoginLimiter.recordFailure(req);
      await logAuthAttempt(matched?.user_id ?? null, normalized, 'login_failed', req);
      res.status(401).json({ error: 'Invalid participant email or password.' });
      return;
    }

    participantLoginLimiter.reset(req);
    await sbUpdate('users', `user_id=eq.${matched.user_id}`, {
      last_login_at: new Date().toISOString(),
    });
    const code = participantCodeOf(matched);
    await createRoleSession(res, 'participant', code, matched.user_id);
    await createRoleSession(res, 'gateway', code, matched.user_id);
    await logAuthAttempt(matched.user_id, normalized, 'success', req);

    const dashboard = await buildParticipantDashboardPayload(matched.user_id);
    res.json({ authenticated: true, dashboard });
  })
);

participantRouter.post(
  '/auth/logout',
  asyncHandler(async (req, res) => {
    await Promise.all([
      clearRoleSession(req, res, 'participant'),
      clearRoleSession(req, res, 'gateway'),
    ]);
    res.json({ authenticated: false });
  })
);

participantRouter.get(
  '/dashboard',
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

participantRouter.patch(
  '/participant',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(profileUpdateLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many profile updates.',
      })
    ) {
      return;
    }

    const updates = req.body ?? {};
    const patch: Record<string, unknown> = {};

    if (typeof updates.name === 'string' && updates.name.trim()) {
      const cleanName = updates.name.trim().slice(0, 120);
      const nameSpam = detectSpamText(cleanName, { minLetters: 2 });
      if (nameSpam) {
        res.status(400).json({ error: `Name rejected: ${nameSpam}` });
        return;
      }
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
    if (typeof updates.bio === 'string') {
      const cleanBio = updates.bio.trim().slice(0, 500);
      const bioSpam = detectSpamText(cleanBio);
      if (bioSpam) {
        res.status(400).json({ error: `Bio rejected: ${bioSpam}` });
        return;
      }
      patch.bio = cleanBio;
    }

    for (const [prop, col, label] of [
      ['github', 'github_url', 'GitHub'],
      ['linkedin', 'linkedin_url', 'LinkedIn'],
      ['portfolio', 'portfolio_url', 'Portfolio'],
    ] as const) {
      if (updates[prop] !== undefined) {
        const url = sanitizeHttpUrl(updates[prop]);
        if (url === null) {
          res.status(400).json({ error: `${label} URL must be a valid http(s) URL.` });
          return;
        }
        patch[col] = url;
      }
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
      if (typeof updates.name === 'string' && updates.name.trim()) {
        memberPatch.member_name = updates.name.trim().slice(0, 120);
      }
      if (typeof updates.role === 'string' && updates.role.trim()) {
        memberPatch.member_role = updates.role.trim().slice(0, 120);
      }
      if (typeof updates.phone === 'string') memberPatch.phone = updates.phone.trim().slice(0, 30);
      if (typeof updates.college === 'string') {
        memberPatch.college = updates.college.trim().slice(0, 200);
      }
      if (typeof updates.branch === 'string') memberPatch.branch = updates.branch.trim().slice(0, 120);
      if (Object.keys(memberPatch).length > 0) {
        await sbUpdate('team_members', `user_id=eq.${user.user_id}`, memberPatch);
      }
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ participant: pub.participant, team: pub.team });
  })
);

participantRouter.post(
  ['/profile/avatar', '/participants/:participantId/avatar'],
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

    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const targetParam = paramStr(req.params.participantId);
    if (targetParam && targetParam !== participantCodeOf(user)) {
      res.status(403).json({ error: 'Forbidden: cannot modify another participant avatar.' });
      return;
    }

    const result = await saveAvatarForUser(user, req.body);
    if (result.error) {
      res.status(result.error.status).json({ error: result.error.message });
      return;
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ participant: pub.participant, team: pub.team });
  })
);

participantRouter.delete(
  ['/profile/avatar', '/participants/:participantId/avatar'],
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const targetParam = paramStr(req.params.participantId);
    if (targetParam && targetParam !== participantCodeOf(user)) {
      res.status(403).json({ error: 'Forbidden: cannot delete another participant avatar.' });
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
    res.json({ participant: pub.participant, team: pub.team });
  })
);

participantRouter.get(
  '/avatars/:participantId',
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

participantRouter.patch(
  '/team',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(teamActionLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many team update requests.',
      })
    ) {
      return;
    }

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
    if (typeof name === 'string' && name.trim()) {
      const cleanName = name.trim().toUpperCase().slice(0, 150);
      const spamErr = detectSpamText(cleanName, { minLetters: 2 });
      if (spamErr) {
        res.status(400).json({ error: `Team name rejected: ${spamErr}` });
        return;
      }
      patch.team_name = cleanName;
    }
    if (typeof domain === 'string' && domain.trim()) {
      patch.domain_theme = domain.trim().toUpperCase().slice(0, 150);
    }
    if (typeof projectName === 'string' && projectName.trim()) {
      const cleanProj = projectName.trim().toUpperCase().slice(0, 200);
      const spamErr = detectSpamText(cleanProj, { minLetters: 2 });
      if (spamErr) {
        res.status(400).json({ error: `Project name rejected: ${spamErr}` });
        return;
      }
      patch.project_name = cleanProj;
    }
    if (typeof projectSummary === 'string') {
      const cleanSum = projectSummary.trim().slice(0, 1000);
      const spamErr = detectSpamText(cleanSum);
      if (spamErr) {
        res.status(400).json({ error: `Project brief rejected: ${spamErr}` });
        return;
      }
      patch.project_summary = cleanSum;
    }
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
    res.json({ team: pub.team });
  })
);

participantRouter.post(
  '/team/create',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(teamCreateLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many team creations.',
      })
    ) {
      return;
    }

    const [existingMem, existingLed] = await Promise.all([
      sbSelectSingle<DbTeamMemberRow>('team_members', `user_id=eq.${user.user_id}&select=team_id,invite_status`),
      sbSelectSingle<DbTeamRow>('teams', `team_leader_id=eq.${user.user_id}&select=team_id`),
    ]);
    if (existingMem || existingLed) {
      res.status(409).json({
        error:
          existingMem?.invite_status === 'pending'
            ? 'Withdraw your pending team join request before creating a new team.'
            : 'You are already part of a registered team.',
      });
      return;
    }

    const { name, domain, projectName, projectSummary, repoUrl } = req.body ?? {};
    const cleanTeamName = String(name || '').trim().toUpperCase().slice(0, 150);
    if (cleanTeamName.length < 2) {
      res.status(400).json({ error: 'Team name is required (min 2 characters).' });
      return;
    }
    const teamSpam = detectSpamText(cleanTeamName, { minLetters: 2 });
    if (teamSpam) {
      res.status(400).json({ error: `Team name rejected: ${teamSpam}` });
      return;
    }

    const cleanProject = String(projectName || 'NEXT ERA BUILD').trim().toUpperCase().slice(0, 200);
    const projectSpam = detectSpamText(cleanProject, { minLetters: 2 });
    if (projectSpam) {
      res.status(400).json({ error: `Project name rejected: ${projectSpam}` });
      return;
    }

    const cleanSummary = String(projectSummary || 'Registered hackathon build project.')
      .trim()
      .slice(0, 1000);
    const summarySpam = detectSpamText(cleanSummary);
    if (summarySpam) {
      res.status(400).json({ error: `Project brief rejected: ${summarySpam}` });
      return;
    }

    let cleanRepo = '';
    if (repoUrl !== undefined && String(repoUrl).trim()) {
      const checked = sanitizeHttpUrl(repoUrl);
      if (checked === null) {
        res.status(400).json({ error: 'Repository URL must be a valid http(s) URL.' });
        return;
      }
      cleanRepo = checked;
    }

    const dupTeam = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_name=eq.${encodeURIComponent(cleanTeamName)}&select=team_id`
    );
    if (dupTeam) {
      res.status(409).json({
        error: `Team "${cleanTeamName}" already exists. Choose a different name or join via Team Code.`,
      });
      return;
    }

    const pCode = participantCodeOf(user);
    const cleanName = fullNameOf(user);
    const cleanDomain = String(domain || 'AI & AUTOMATION').trim().toUpperCase().slice(0, 150);
    const generatedCode = await generateUniqueTeamCode(cleanTeamName);
    const assignedBay = `BAY-${crypto.randomInt(25, 55)} // SECTOR C`;

    const [createdTeam] = await sbInsert<DbTeamRow>('teams', {
      team_name: cleanTeamName,
      domain_theme: cleanDomain,
      project_name: cleanProject,
      team_leader_id: user.user_id,
      team_size: 1,
      team_code: generatedCode,
      project_summary: cleanSummary,
      repo_url: cleanRepo,
      registration_status: 'Pending',
      payment_status: 'Pending',
      table_number: assignedBay,
      mentor_assigned: 'Pending Assignment',
      max_members: MAX_TEAM_MEMBERS,
    });

    await sbInsert('team_members', {
      team_id: createdTeam.team_id,
      user_id: user.user_id,
      invited_email: user.email.toLowerCase(),
      invite_status: 'accepted',
      joined_at: new Date().toISOString(),
      member_code: pCode,
      member_name: cleanName,
      member_role: 'Team Lead',
      phone: user.contact_number || '+91 98000 00000',
      college: user.college_name || 'Tech Institute',
      branch: user.branch || 'Engineering & Technology',
      is_leader: true,
    });

    await sbUpdate('users', `user_id=eq.${user.user_id}`, {
      display_role: 'TEAM LEAD // BUILDER',
    });

    sseHub.broadcastGlobalSync('teams');
    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.status(201).json({ team: pub.team });
  })
);

participantRouter.post(
  '/team/join',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(teamJoinLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many team join attempts.',
      })
    ) {
      return;
    }

    const [existingMem, existingLed] = await Promise.all([
      sbSelectSingle<DbTeamMemberRow>('team_members', `user_id=eq.${user.user_id}&select=team_id,invite_status`),
      sbSelectSingle<DbTeamRow>('teams', `team_leader_id=eq.${user.user_id}&select=team_id`),
    ]);
    if (existingMem || existingLed) {
      res.status(409).json({
        error:
          existingMem?.invite_status === 'pending'
            ? 'You already have a pending join request awaiting Team Lead approval.'
            : 'You are already part of a registered team.',
      });
      return;
    }

    const { teamCode } = req.body ?? {};
    const cleanCode = String(teamCode || '').trim().toUpperCase();
    if (!cleanCode || cleanCode.length > 40) {
      res.status(400).json({ error: 'Valid Team Code is required.' });
      return;
    }

    const team = await findTeamByCode(cleanCode);
    if (!team) {
      res.status(404).json({ error: `No team found with code "${cleanCode}".` });
      return;
    }

    if (team.payment_status === 'Verified') {
      res.status(403).json({
        error: 'Team roster is locked after payment verification. Contact Organizers for changes.',
      });
      return;
    }

    const cleanEmail = user.email.toLowerCase();
    const currentMembers = await sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${team.team_id}&select=team_member_id,user_id,invite_status,is_leader`
    );

    const acceptedMembers = currentMembers.filter(
      (m) => m.invite_status === 'accepted' || m.is_leader
    );
    const pendingRequests = currentMembers.filter(
      (m) => m.invite_status === 'pending' && !m.is_leader
    );

    const teamCap = resolveTeamMemberCap(team);
    if (acceptedMembers.length >= teamCap) {
      res.status(400).json({
        error: `Team ${team.team_name} has already reached max capacity (${teamCap} members).`,
      });
      return;
    }
    if (pendingRequests.length >= MAX_PENDING_JOIN_REQUESTS) {
      res.status(429).json({
        error: 'This team already has too many pending join requests awaiting approval.',
      });
      return;
    }

    const pCode = participantCodeOf(user);
    const cleanName = fullNameOf(user);
    await sbInsert<DbTeamMemberRow>('team_members', {
      team_id: team.team_id,
      user_id: user.user_id,
      invited_email: cleanEmail,
      invite_status: 'pending',
      joined_at: new Date().toISOString(),
      member_code: pCode,
      member_name: cleanName,
      member_role: 'Core Developer',
      phone: user.contact_number || '+91 98000 00000',
      college: user.college_name || 'Tech Institute',
      branch: user.branch || 'Engineering & Technology',
      is_leader: false,
    });

    sseHub.broadcastGlobalSync('teams');
    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.status(202).json({ pendingApproval: true, team: pub.team });
  })
);

participantRouter.delete(
  '/team/join-request',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(teamActionLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many requests.',
      })
    ) {
      return;
    }

    await sbDelete(
      'team_members',
      `user_id=eq.${user.user_id}&invite_status=eq.pending&is_leader=eq.false`
    );

    sseHub.broadcastGlobalSync('teams');
    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ team: pub.team });
  })
);

participantRouter.post(
  '/team/requests/:requestId/approve',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(teamActionLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many approval actions.',
      })
    ) {
      return;
    }

    const requestId = Number.parseInt(paramStr(req.params.requestId), 10);
    if (!Number.isFinite(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'Invalid join request ID.' });
      return;
    }

    const team = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_leader_id=eq.${user.user_id}&select=*`
    );
    if (!team) {
      res.status(403).json({ error: 'Only the team lead can approve join requests.' });
      return;
    }
    if (team.payment_status === 'Verified') {
      res.status(403).json({
        error: 'Team roster is locked after payment verification.',
      });
      return;
    }

    const pendingRow = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `team_member_id=eq.${requestId}&team_id=eq.${team.team_id}&invite_status=eq.pending&is_leader=eq.false&select=*`
    );
    if (!pendingRow) {
      res.status(404).json({ error: 'Pending join request not found.' });
      return;
    }

    const teamCap = resolveTeamMemberCap(team);
    const acceptedBefore = await sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${team.team_id}&invite_status=eq.accepted&select=team_member_id`
    );
    if (acceptedBefore.length >= teamCap) {
      res.status(400).json({
        error: `Maximum team capacity (${teamCap} members) reached.`,
      });
      return;
    }

    await sbUpdate('team_members', `team_member_id=eq.${requestId}`, {
      invite_status: 'accepted',
      joined_at: new Date().toISOString(),
    });

    const acceptedAfter = await sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${team.team_id}&invite_status=eq.accepted&select=team_member_id`
    );
    if (acceptedAfter.length > teamCap) {
      await sbUpdate('team_members', `team_member_id=eq.${requestId}`, {
        invite_status: 'pending',
      }).catch(() => {});
      res.status(409).json({
        error: `Maximum team capacity (${teamCap} members) reached.`,
      });
      return;
    }

    await sbUpdate('teams', `team_id=eq.${team.team_id}`, {
      team_size: acceptedAfter.length,
    });

    sseHub.broadcastGlobalSync('teams');
    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ team: pub.team });
  })
);

participantRouter.post(
  '/team/requests/:requestId/reject',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(teamActionLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many rejection actions.',
      })
    ) {
      return;
    }

    const requestId = Number.parseInt(paramStr(req.params.requestId), 10);
    if (!Number.isFinite(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'Invalid join request ID.' });
      return;
    }

    const team = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_leader_id=eq.${user.user_id}&select=*`
    );
    if (!team) {
      res.status(403).json({ error: 'Only the team lead can reject join requests.' });
      return;
    }

    const deleted = await sbDelete<DbTeamMemberRow>(
      'team_members',
      `team_member_id=eq.${requestId}&team_id=eq.${team.team_id}&invite_status=eq.pending&is_leader=eq.false`
    );
    if (deleted.length === 0) {
      res.status(404).json({ error: 'Pending join request not found.' });
      return;
    }

    sseHub.broadcastGlobalSync('teams');
    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ team: pub.team });
  })
);

participantRouter.post(
  '/team/members',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    res.status(410).json({
      error:
        'Direct email invitations are currently disabled. Share your Team Code so teammates can request to join from the My Team page.',
    });
  })
);

participantRouter.delete(
  '/team/members/:memberId',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(teamActionLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many team member updates.',
      })
    ) {
      return;
    }

    const team = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_leader_id=eq.${user.user_id}&select=*`
    );
    if (!team) {
      res.status(403).json({ error: 'Only the team lead can remove members from the team.' });
      return;
    }
    if (team.payment_status === 'Verified') {
      res.status(403).json({
        error: 'Team roster is locked after payment verification. Contact Organizers for changes.',
      });
      return;
    }

    const memberParam = paramStr(req.params.memberId).trim();
    if (!memberParam) {
      res.status(400).json({ error: 'Member ID is required.' });
      return;
    }

    let targetMember = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${team.team_id}&member_code=eq.${encodeURIComponent(memberParam)}&select=*`
    );
    if (!targetMember) {
      const targetUser = await sbSelectSingle<DbUserRow>(
        'users',
        `participant_code=eq.${encodeURIComponent(memberParam)}&role=eq.participant&select=user_id`
      );
      if (targetUser) {
        targetMember = await sbSelectSingle<DbTeamMemberRow>(
          'team_members',
          `team_id=eq.${team.team_id}&user_id=eq.${targetUser.user_id}&select=*`
        );
      }
    }
    if (!targetMember) {
      res.status(404).json({ error: 'Team member not found on your roster.' });
      return;
    }
    if (targetMember.is_leader || targetMember.user_id === user.user_id) {
      res.status(400).json({ error: 'Team lead cannot remove themselves from the team.' });
      return;
    }

    await sbDelete('team_members', `team_member_id=eq.${targetMember.team_member_id}`);
    if (targetMember.user_id) {
      await sbDelete(
        'tickets',
        `user_id=eq.${targetMember.user_id}&team_id=eq.${team.team_id}`
      ).catch(() => {});
    }

    const acceptedRemaining = await sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${team.team_id}&invite_status=eq.accepted&select=team_member_id`
    );
    await sbUpdate('teams', `team_id=eq.${team.team_id}`, {
      team_size: Math.max(1, acceptedRemaining.length),
    });

    sseHub.broadcastGlobalSync('teams');
    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ team: pub.team });
  })
);

participantRouter.get(
  '/tickets/team',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    const payload = await buildTeamTicketsPayload(user.user_id);
    if (!payload) {
      res.status(404).json({ error: 'Team ticket data not found.' });
      return;
    }
    res.json(payload);
  })
);

async function resolveVerifiedTicketPass(req: Request, res: Response) {
  const user = await requireParticipantAuth(req, res);
  if (!user) return null;

  const payload = await buildTeamTicketsPayload(user.user_id);
  if (!payload) {
    res.status(404).json({ error: 'Team ticket data not found.' });
    return null;
  }
  if (payload.paymentStatus !== 'Verified') {
    res.status(403).json({ error: 'Tickets are locked until team payment is verified.' });
    return null;
  }

  const requestedParticipantId =
    typeof req.query.participantId === 'string' ? req.query.participantId.trim() : '';
  const targetEntry = requestedParticipantId
    ? payload.passes.find((entry) => entry.pass.participantId === requestedParticipantId)
    : payload.passes.find((entry) => entry.pass.participantId === payload.currentParticipantId) ??
      payload.passes[0];

  if (!targetEntry) {
    res.status(403).json({ error: 'Requested participant pass does not belong to your team.' });
    return null;
  }

  const rawWidth = Number(req.query.width);
  const width = Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : 512;
  return { pass: targetEntry.pass, width };
}

participantRouter.get(
  '/tickets/qr',
  asyncHandler(async (req, res) => {
    const resolved = await resolveVerifiedTicketPass(req, res);
    if (!resolved) return;

    const qrImageDataUrl = await generateTicketQrDataUrl(resolved.pass.qrPayload, resolved.width);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      participantId: resolved.pass.participantId,
      ticketCode: resolved.pass.ticketCode,
      qrPayload: resolved.pass.qrPayload,
      qrImageDataUrl,
    });
  })
);

participantRouter.get(
  '/tickets/qr.png',
  asyncHandler(async (req, res) => {
    const resolved = await resolveVerifiedTicketPass(req, res);
    if (!resolved) return;

    const pngBuffer = await generateTicketQrPngBuffer(resolved.pass.qrPayload, resolved.width);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${resolved.pass.ticketCode.replace(/[^a-zA-Z0-9._-]/g, '')}.png"`
    );
    res.send(pngBuffer);
  })
);

participantRouter.get(
  '/payment/status',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    const status = await buildTeamPaymentStatusPayload(user.user_id);
    if (!status) {
      res.status(404).json({ error: 'Team payment record not found.' });
      return;
    }
    res.json(status);
  })
);

participantRouter.get(
  '/payment/receipt/pdf',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    const [statusPayload, dashboardPayload] = await Promise.all([
      buildTeamPaymentStatusPayload(user.user_id),
      buildParticipantDashboardPayload(user.user_id),
    ]);
    if (!statusPayload || !dashboardPayload) {
      res.status(404).json({ error: 'Team payment record not found.' });
      return;
    }
    if (!statusPayload.canDownloadReceipt || !statusPayload.verifiedRecord) {
      res.status(403).json({
        error: 'E-Receipt download is only available after registration is completed and payment is verified.',
        condition: statusPayload.condition,
        statusLabel: statusPayload.statusLabel,
      });
      return;
    }

    const receiptInput = buildReceiptInputFromRecord({
      record: statusPayload.verifiedRecord,
      payment: statusPayload.payment,
      team: dashboardPayload.team,
      eventConfig: dashboardPayload.eventConfig,
    });
    const pdfBytes = buildPaymentReceiptPdf(receiptInput);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="HACKUTSAV27-E-Receipt-${receiptInput.receiptNumber}.pdf"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(Buffer.from(pdfBytes));
  })
);

participantRouter.post(
  '/payment/submit',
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
      res.status(403).json({ error: 'Only the team leader can submit team payment references.' });
      return;
    }

    if (
      !consumeLimiter(paymentSubmitLimiter, req, res, {
        suffix: `team:${myMembership.team_id}`,
        message: 'Too many payment submissions for this team.',
      })
    ) {
      return;
    }

    const { transactionRef, method, note } = req.body ?? {};
    if (!transactionRef || String(transactionRef).trim().length < 6) {
      res.status(400).json({ error: 'Please enter a valid transaction reference ID (min 6 chars).' });
      return;
    }

    const team = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_id=eq.${myMembership.team_id}&select=*`
    );
    if (!team) {
      res.status(404).json({ error: 'Team record not found.' });
      return;
    }
    if (team.payment_status === 'Verified') {
      res.status(409).json({ error: 'Team payment has already been verified.' });
      return;
    }

    const ref = String(transactionRef).trim().toUpperCase().slice(0, 100);
    const refSpam = detectSpamText(ref);
    if (refSpam) {
      res.status(400).json({ error: `Transaction reference rejected: ${refSpam}` });
      return;
    }

    const existingTeamPays = await sbSelect<DbPaymentRow>(
      'payments',
      `team_id=eq.${team.team_id}&select=payment_id,utr_number,upi_or_transaction_id,verification_status`
    );
    if (existingTeamPays.some((p) => p.utr_number?.toUpperCase() === ref)) {
      res.status(409).json({ error: 'This transaction reference has already been submitted.' });
      return;
    }
    const pendingManualCount = existingTeamPays.filter(
      (p) =>
        p.verification_status === 'pending' &&
        !p.upi_or_transaction_id?.startsWith('order_')
    ).length;
    if (pendingManualCount >= 3) {
      res.status(429).json({
        error: 'You already have pending payment submissions awaiting verification.',
      });
      return;
    }

    const teamMembers = await sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${team.team_id}&select=team_member_id,is_leader,invite_status`
    );
    const confirmedMemberCount = Math.min(
      MAX_TEAM_MEMBERS,
      Math.max(
        1,
        teamMembers.filter((m) => m.invite_status === 'accepted' || m.is_leader).length ||
          team.team_size ||
          1
      )
    );
    const expectedFeeAmount = calculateTeamFee(confirmedMemberCount);
    const payCode = `PAY-${crypto.randomInt(200, 9999)}`;

    await sbInsert('payments', {
      payment_code: payCode,
      team_id: team.team_id,
      participant_id: user.user_id,
      payer_name: fullNameOf(user).toUpperCase(),
      member_count: confirmedMemberCount,
      amount: expectedFeeAmount,
      currency: 'INR',
      upi_or_transaction_id: ref,
      utr_number: ref,
      payment_date: new Date().toISOString(),
      verification_status: 'pending',
      method: String(method || 'UPI Instant Transfer').slice(0, 80),
      note: String(note || 'Submitted for verification by team leader.').slice(0, 500),
      verified_by_label: 'Pending Verification',
    });

    await sbUpdate('teams', `team_id=eq.${team.team_id}`, { payment_status: 'Pending' });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    sseHub.broadcastGlobalSync('payments');
    res.json({ payment: pub.payment });
  })
);

// ---------------- RAZORPAY CHECKOUT (TEST & LIVE) ----------------

async function finalizeVerifiedRazorpayPayment(params: {
  payment: DbPaymentRow;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  channelMethod?: string;
  sourceLabel: string;
}): Promise<{ alreadyVerified: boolean }> {
  const { payment, razorpayOrderId, razorpayPaymentId, channelMethod, sourceLabel } = params;
  if (
    payment.verification_status === 'verified' &&
    payment.utr_number === razorpayPaymentId
  ) {
    return { alreadyVerified: true };
  }

  const prevStatus = payment.verification_status;
  const mode = getRazorpayMode();
  const modeTag = mode === 'test' ? 'TEST MODE' : 'LIVE';
  const methodLabel = channelMethod
    ? `Razorpay (${channelMethod.toUpperCase()})`
    : 'Razorpay Checkout';

  await sbUpdate('payments', `payment_id=eq.${payment.payment_id}`, {
    verification_status: 'verified',
    upi_or_transaction_id: razorpayOrderId,
    utr_number: razorpayPaymentId,
    payment_date: new Date().toISOString(),
    method: methodLabel.slice(0, 80),
    verified_by_label:
      mode === 'test' ? 'Razorpay Gateway (Test Mode)' : 'Razorpay Gateway (Auto-Verified)',
    note: `Auto-verified via ${sourceLabel} [${modeTag}] (${razorpayPaymentId}).`.slice(0, 500),
  });

  await sbUpdate<DbTeamRow>('teams', `team_id=eq.${payment.team_id}`, {
    payment_status: 'Verified',
    registration_status: 'Confirmed',
  });

  await sbInsert('payment_audit_logs', {
    audit_code: `PAUD-${crypto.randomInt(100, 9999)}`,
    payment_id: payment.payment_id,
    payment_code: payment.payment_code || `PAY-${payment.payment_id}`,
    previous_status: prevStatus,
    new_status: 'Verified',
    admin_username: 'razorpay_gateway',
    evidence_note: `${sourceLabel} [${modeTag}] order=${razorpayOrderId} payment=${razorpayPaymentId}`,
  });

  sseHub.broadcastGlobalSync('payments');
  sseHub.broadcastGlobalSync('teams');
  return { alreadyVerified: false };
}

participantRouter.get(
  '/payment/razorpay/config',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    const enabled = isRazorpayConfigured();
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      enabled,
      mode: enabled ? getRazorpayMode() : 'disabled',
      keyId: enabled ? env.razorpayKeyId : null,
    });
  })
);

participantRouter.post(
  '/payment/razorpay/order',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    if (!isRazorpayConfigured()) {
      res.status(503).json({
        error: 'Online Razorpay checkout is not configured yet. Please use manual UPI transfer or try later.',
      });
      return;
    }

    const myMembership = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${user.user_id}&select=*`
    );
    if (!myMembership) {
      res.status(404).json({ error: 'Create or join a team before initiating payment.' });
      return;
    }
    if (!myMembership.is_leader) {
      res.status(403).json({ error: 'Only the team leader can initiate team payment.' });
      return;
    }

    if (
      !consumeLimiter(razorpayOrderLimiter, req, res, {
        suffix: `team:${myMembership.team_id}`,
        message: 'Too many checkout attempts for this team.',
      })
    ) {
      return;
    }

    const team = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_id=eq.${myMembership.team_id}&select=*`
    );
    if (!team) {
      res.status(404).json({ error: 'Team record not found.' });
      return;
    }
    if (team.payment_status === 'Verified') {
      res.status(409).json({ error: 'Team payment has already been verified.' });
      return;
    }

    const teamMembers = await sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${team.team_id}&select=team_member_id,is_leader,invite_status`
    );
    const confirmedMemberCount = Math.min(
      MAX_TEAM_MEMBERS,
      Math.max(
        1,
        teamMembers.filter((m) => m.invite_status === 'accepted' || m.is_leader).length ||
          team.team_size ||
          1
      )
    );
    const expectedFeeAmount = calculateTeamFee(confirmedMemberCount);
    const mode = getRazorpayMode();
    const safeTeamCode = (team.team_code || `T${team.team_id}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 12);

    // Check if there is already a reusable pending Razorpay order with the exact same team size & fee
    const existingPending = await sbSelect<DbPaymentRow>(
      'payments',
      `team_id=eq.${team.team_id}&verification_status=eq.pending&select=*&order=payment_id.desc`
    );
    const pendingRazorpay = existingPending.filter((p) =>
      p.upi_or_transaction_id?.startsWith('order_')
    );
    const reusable = pendingRazorpay.find(
      (p) =>
        Number(p.amount) === expectedFeeAmount &&
        Number(p.member_count) === confirmedMemberCount
    );

    if (reusable) {
      res.json({
        orderId: reusable.upi_or_transaction_id,
        amount: Math.round(expectedFeeAmount * 100),
        amountRupees: expectedFeeAmount,
        currency: 'INR',
        keyId: env.razorpayKeyId,
        mode,
        teamName: team.team_name,
        teamCode: team.team_code,
        memberCount: confirmedMemberCount,
        prefill: {
          name: fullNameOf(user),
          email: user.email || '',
          contact: user.contact_number || '',
        },
      });
      return;
    }

    // Mark stale pending Razorpay orders for a different team size as failed so ledger stays clean
    for (const stale of pendingRazorpay) {
      await sbUpdate('payments', `payment_id=eq.${stale.payment_id}`, {
        verification_status: 'failed',
        note: `Superseded because team size/fee changed to ${confirmedMemberCount} member(s) / ₹${expectedFeeAmount}.`,
      });
    }

    const receiptCode = `HU27-${safeTeamCode}-${Date.now().toString(36).slice(-5)}`.slice(0, 40);
    const order = await createRazorpayOrder({
      amountInRupees: expectedFeeAmount,
      currency: 'INR',
      receipt: receiptCode,
      notes: {
        team_id: String(team.team_id),
        team_code: String(team.team_code || ''),
        team_name: String(team.team_name || '').slice(0, 120),
        member_count: String(confirmedMemberCount),
        leader_user_id: String(user.user_id),
      },
    });

    const payCode = `RZP-${crypto.randomInt(1000, 99999)}`;
    await sbInsert('payments', {
      payment_code: payCode,
      team_id: team.team_id,
      participant_id: user.user_id,
      payer_name: fullNameOf(user).toUpperCase(),
      member_count: confirmedMemberCount,
      amount: expectedFeeAmount,
      currency: 'INR',
      upi_or_transaction_id: order.id,
      utr_number: order.id,
      payment_date: new Date().toISOString(),
      verification_status: 'pending',
      method: 'Razorpay Checkout',
      note: `Razorpay order created [${mode.toUpperCase()} MODE] awaiting payment completion.`,
      verified_by_label: 'Awaiting Razorpay Payment',
    });

    res.json({
      orderId: order.id,
      amount: order.amount,
      amountRupees: expectedFeeAmount,
      currency: order.currency,
      keyId: env.razorpayKeyId,
      mode,
      teamName: team.team_name,
      teamCode: team.team_code,
      memberCount: confirmedMemberCount,
      prefill: {
        name: fullNameOf(user),
        email: user.email || '',
        contact: user.contact_number || '',
      },
    });
  })
);

participantRouter.post(
  '/payment/razorpay/verify',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    if (!isRazorpayConfigured()) {
      res.status(503).json({ error: 'Razorpay is not configured on this server.' });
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
    if (!myMembership.is_leader) {
      res.status(403).json({ error: 'Only the team leader can verify team payment.' });
      return;
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};
    const orderId = typeof razorpay_order_id === 'string' ? razorpay_order_id.trim() : '';
    const paymentId = typeof razorpay_payment_id === 'string' ? razorpay_payment_id.trim() : '';
    const signature = typeof razorpay_signature === 'string' ? razorpay_signature.trim() : '';

    if (
      !/^order_[A-Za-z0-9]+$/.test(orderId) ||
      !/^pay_[A-Za-z0-9]+$/.test(paymentId) ||
      !/^[a-fA-F0-9]{64}$/.test(signature)
    ) {
      res.status(400).json({ error: 'Invalid Razorpay verification payload.' });
      return;
    }

    const payment = await sbSelectSingle<DbPaymentRow>(
      'payments',
      `upi_or_transaction_id=eq.${encodeURIComponent(orderId)}&team_id=eq.${myMembership.team_id}&select=*`
    );
    if (!payment) {
      res.status(404).json({ error: 'Matching Razorpay order not found for your team.' });
      return;
    }

    if (
      payment.verification_status === 'verified' &&
      payment.utr_number === paymentId
    ) {
      const [statusPayload, dashboardPayload] = await Promise.all([
        buildTeamPaymentStatusPayload(user.user_id),
        buildParticipantDashboardPayload(user.user_id),
      ]);
      res.json({
        verified: true,
        alreadyVerified: true,
        status: statusPayload,
        dashboard: dashboardPayload,
      });
      return;
    }

    const validSignature = verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature,
    });
    if (!validSignature) {
      res.status(400).json({ error: 'Payment signature verification failed. Please contact support if money was debited.' });
      return;
    }

    // Double-check directly with Razorpay Orders/Payments API (amount, currency, order binding, status)
    const remotePayment = await fetchRazorpayPayment(paymentId);
    const expectedPaise = Math.round(Number(payment.amount) * 100);
    if (
      remotePayment.order_id !== orderId ||
      remotePayment.currency !== 'INR' ||
      remotePayment.amount !== expectedPaise ||
      (remotePayment.status !== 'captured' && remotePayment.status !== 'authorized')
    ) {
      res.status(400).json({
        error: `Razorpay payment check failed (status: ${remotePayment.status}, amount mismatch or invalid order).`,
      });
      return;
    }

    await finalizeVerifiedRazorpayPayment({
      payment,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      channelMethod: remotePayment.method,
      sourceLabel: 'Razorpay Checkout Verify',
    });

    const [statusPayload, dashboardPayload] = await Promise.all([
      buildTeamPaymentStatusPayload(user.user_id),
      buildParticipantDashboardPayload(user.user_id),
    ]);

    res.json({
      verified: true,
      alreadyVerified: false,
      status: statusPayload,
      dashboard: dashboardPayload,
    });
  })
);

participantRouter.post(
  '/payment/razorpay/webhook',
  asyncHandler(async (req, res) => {
    if (!env.razorpayWebhookSecret) {
      res.status(503).json({ error: 'Razorpay webhook secret is not configured.' });
      return;
    }

    const signature = String(req.headers['x-razorpay-signature'] || '').trim();
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!rawBody || !/^[a-fA-F0-9]{64}$/.test(signature)) {
      res.status(400).json({ error: 'Missing webhook payload or signature.' });
      return;
    }

    if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const eventType = String(req.body?.event || '');
    if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
      res.json({ ok: true, ignored: true, event: eventType });
      return;
    }

    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderId = String(paymentEntity?.order_id || req.body?.payload?.order?.entity?.id || '').trim();
    const paymentId = String(paymentEntity?.id || '').trim();
    const amountPaise = Number(paymentEntity?.amount || 0);
    const currency = String(paymentEntity?.currency || 'INR');
    const channelMethod = typeof paymentEntity?.method === 'string' ? paymentEntity.method : undefined;

    if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) {
      res.json({ ok: true, ignored: true, reason: 'missing_ids' });
      return;
    }

    const payment = await sbSelectSingle<DbPaymentRow>(
      'payments',
      `upi_or_transaction_id=eq.${encodeURIComponent(orderId)}&select=*`
    );
    if (!payment) {
      res.json({ ok: true, ignored: true, reason: 'order_not_found' });
      return;
    }

    const expectedPaise = Math.round(Number(payment.amount) * 100);
    if (currency !== 'INR' || amountPaise !== expectedPaise) {
      res.status(400).json({ error: 'Webhook amount or currency mismatch.' });
      return;
    }

    await finalizeVerifiedRazorpayPayment({
      payment,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      channelMethod,
      sourceLabel: `Razorpay Webhook (${eventType})`,
    });

    res.json({ ok: true, verified: true });
  })
);

participantRouter.patch(
  '/schedule/:id/bookmark',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const sch = await sbSelectSingle<DbScheduleRow>(
      'event_schedule',
      `schedule_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=id`
    );
    if (!sch) {
      res.status(404).json({ error: 'Schedule item not found' });
      return;
    }

    const existing = await sbSelectSingle<{ user_id: number }>(
      'user_schedule_bookmarks',
      `user_id=eq.${user.user_id}&schedule_id=eq.${sch.id}&select=user_id`
    );
    if (existing) {
      await sbDeleteCompatBookmark(user.user_id, sch.id);
    } else {
      await sbInsert('user_schedule_bookmarks', { user_id: user.user_id, schedule_id: sch.id });
    }

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    res.json({ schedule: pub.schedule });
  })
);

async function sbDeleteCompatBookmark(userId: number, scheduleId: number): Promise<void> {
  const { sbDelete } = await import('../data/supabaseClient.js');
  await sbDelete(
    'user_schedule_bookmarks',
    `user_id=eq.${userId}&schedule_id=eq.${scheduleId}`
  );
}

participantRouter.patch(
  '/food/:id/confirm',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const idParam = paramStr(req.params.id);
    const numMatch = idParam.match(/^(?:FOOD-)?(\d+)$/i);
    let slot = await sbSelectSingle<DbMealSlotRow>(
      'meal_slots',
      `slot_code=eq.${encodeURIComponent(idParam)}&select=meal_slot_id`
    );
    if (!slot && numMatch) {
      slot = await sbSelectSingle<DbMealSlotRow>(
        'meal_slots',
        `meal_slot_id=eq.${numMatch[1]}&select=meal_slot_id`
      );
    }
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

participantRouter.patch(
  '/announcements/:id/read',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const ann = await sbSelectSingle<DbAnnouncementRow>(
      'announcements',
      `ann_code=eq.${encodeURIComponent(paramStr(req.params.id))}&select=id`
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

participantRouter.post(
  '/announcements/read-all',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;

    const allAnn = await getCachedAnnouncementRows();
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

participantRouter.post(
  '/contact',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(supportLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many support submissions.',
      })
    ) {
      return;
    }

    const { subject, category, message } = req.body ?? {};
    const cleanSubject = String(subject || '').trim().slice(0, 200);
    const cleanMessage = String(message || '').trim().slice(0, 2000);
    if (!cleanSubject || !cleanMessage) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }
    const subjSpam = detectSpamText(cleanSubject, { minLetters: 2 });
    const msgSpam = detectSpamText(cleanMessage, { minLetters: 2 });
    if (subjSpam || msgSpam) {
      res.status(400).json({ error: subjSpam || msgSpam || 'Invalid support submission.' });
      return;
    }

    const openContacts = await sbSelect<{ id: number }>(
      'contact_messages',
      `user_id=eq.${user.user_id}&status=neq.Resolved&select=id`
    );
    if (openContacts.length >= 5) {
      res.status(429).json({
        error: 'You have reached the limit of 5 open support tickets. Wait for resolution.',
      });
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
      subject: cleanSubject,
      category: String(category || 'General').slice(0, 60),
      message: cleanMessage,
      status: 'Open',
      is_read: false,
      created_at_label: nowLabel,
    });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    sseHub.broadcastGlobalSync('contacts');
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

participantRouter.post(
  '/requests',
  asyncHandler(async (req, res) => {
    const user = await requireParticipantAuth(req, res);
    if (!user) return;
    if (
      !consumeLimiter(supportLimiter, req, res, {
        suffix: `u:${user.user_id}`,
        message: 'Too many request submissions.',
      })
    ) {
      return;
    }

    const { category, message } = req.body ?? {};
    const cleanMessage = String(message || '').trim().slice(0, 2000);
    if (!cleanMessage || cleanMessage.length < 5) {
      res.status(400).json({ error: 'Please describe your request (minimum 5 characters).' });
      return;
    }
    const reqSpam = detectSpamText(cleanMessage, { minLetters: 2 });
    if (reqSpam) {
      res.status(400).json({ error: `Request rejected: ${reqSpam}` });
      return;
    }

    const pendingReqs = await sbSelect<{ id: number }>(
      'participant_requests',
      `user_id=eq.${user.user_id}&status=eq.New&select=id`
    );
    if (pendingReqs.length >= 5) {
      res.status(429).json({
        error: 'You have reached the limit of 5 active organizer requests.',
      });
      return;
    }

    const myMembership = await sbSelectSingle<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${user.user_id}&select=team_id`
    );
    const team = myMembership
      ? await sbSelectSingle<DbTeamRow>(
          'teams',
          `team_id=eq.${myMembership.team_id}&select=team_id,team_name`
        )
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
      message: cleanMessage,
      status: 'New',
      submitted_at_label: nowLabel,
    });

    const pub = (await buildParticipantDashboardPayload(user.user_id))!;
    sseHub.broadcastGlobalSync('requests');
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
