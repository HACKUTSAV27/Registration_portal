import crypto from 'node:crypto';
import type {
  AdminDashboardPayload,
  AdminOverviewStats,
  AdminParticipantRecord,
  AdminPaymentRecord,
  AdminProfile,
  AdminTeamRecord,
  Announcement,
  ContactTicket,
  DashboardPayload,
  EventConfig,
  FoodItem,
  MyPendingTeamJoin,
  OrganizerContact,
  Participant,
  ParticipantRequest,
  PaymentAuditEntry,
  PaymentInfo,
  PaymentStatus,
  PendingJoinRequest,
  RegistrationStatus,
  ScheduleItem,
  SharedEventTimer,
  TeamInfo,
  TicketInfo,
  VolunteerDashboardPayload,
  VolunteerProfile,
} from '../../src/types/dashboard.js';
import type {
  TeamTicketData,
  TeamTicketMember,
} from '../../src/types/tickets.js';
import { env } from '../config/env.js';
import { TtlCache } from '../lib/cache.js';
import { formatTicketQrText, hashPasswordArgon2id } from '../security/auth.js';
import {
  sbInsert,
  sbSelect,
  sbSelectSingle,
  sbUpdate,
} from './supabaseClient.js';

export const sharedCache = new TtlCache(256);

export const MAX_TEAM_MEMBERS = 4;
export const MAX_PENDING_JOIN_REQUESTS = 6;

export function resolveTeamMemberCap(
  team?: Pick<DbTeamRow, 'max_members'> | null
): number {
  return Math.min(MAX_TEAM_MEMBERS, Math.max(1, team?.max_members || MAX_TEAM_MEMBERS));
}

/**
 * Resolves whether a team's registration payment is complete & verified.
 * Future Razorpay verification webhooks/callbacks should set both
 * `payments.verification_status = 'verified'` and `teams.payment_status = 'Verified'`.
 */
export function isTeamPaymentVerified(
  teamRow: Pick<DbTeamRow, 'payment_status'> | null | undefined,
  latestPay?: Pick<DbPaymentRow, 'verification_status'> | null
): boolean {
  if (!teamRow || teamRow.payment_status !== 'Verified') {
    return false;
  }
  return !latestPay || latestPay.verification_status === 'verified';
}

export function resolveTeamPaymentStatus(
  teamRow: Pick<DbTeamRow, 'payment_status'> | null | undefined,
  latestPay?: Pick<DbPaymentRow, 'verification_status'> | null
): TeamTicketData['paymentStatus'] {
  if (isTeamPaymentVerified(teamRow, latestPay)) {
    return 'Verified';
  }
  if (latestPay) {
    const mapped = mapDbPaymentStatusToUi(latestPay.verification_status);
    return mapped === 'Verified' ? 'Pending' : mapped;
  }
  return teamRow?.payment_status === 'Verified' ? 'Pending' : teamRow?.payment_status || 'Pending';
}

export async function issueTicketForParticipant(params: {
  userId: number;
  participantCode: string;
  participantName: string;
  teamId: number;
  paymentId: number | null;
  seatZone: string;
  registrationStatus: RegistrationStatus;
}): Promise<DbTicketRow> {
  const existing = await sbSelectSingle<DbTicketRow>(
    'tickets',
    `user_id=eq.${params.userId}&select=*`
  );
  if (existing) {
    return existing;
  }

  const suffix = crypto.randomInt(10, 99);
  const uniqueCode = `HU27-PASS-${params.participantCode.slice(-4)}-${suffix}`;
  const pin = String(crypto.randomInt(1000, 9999));
  const qrPayload = formatTicketQrText({
    name: params.participantName,
    participantId: params.participantCode,
  });

  try {
    const [inserted] = await sbInsert<DbTicketRow>('tickets', {
      user_id: params.userId,
      unique_code: uniqueCode,
      team_id: params.teamId,
      payment_id: params.paymentId,
      entry_status: 'not_checked_in',
      pass_type: 'FULL ACCESS // 24-HR HACKER PASS',
      seat_zone: params.seatZone || 'PENDING BAY',
      qr_payload: qrPayload,
      registration_status: params.registrationStatus,
      gate_pass_pin: pin,
    });
    if (inserted) return inserted;
  } catch (err) {
    const fallback = await sbSelectSingle<DbTicketRow>(
      'tickets',
      `user_id=eq.${params.userId}&select=*`
    );
    if (fallback) return fallback;
    throw err;
  }

  const fetched = await sbSelectSingle<DbTicketRow>(
    'tickets',
    `user_id=eq.${params.userId}&select=*`
  );
  if (!fetched) {
    throw new Error('Failed to issue participant ticket.');
  }
  return fetched;
}

export function ensureTicketQrPayload(
  ticketRow: DbTicketRow,
  participantId: string,
  participantName: string
): string {
  const expected = formatTicketQrText({
    name: participantName,
    participantId,
  });
  if (ticketRow.qr_payload === expected) {
    return expected;
  }
  ticketRow.qr_payload = expected;
  void sbUpdate('tickets', `user_id=eq.${ticketRow.user_id}`, { qr_payload: expected }).catch(
    () => {}
  );
  return expected;
}

export function invalidateConfigCache(): void {
  sharedCache.delete('event_config');
}

export function invalidateTimerCache(): void {
  sharedCache.delete('event_timer_raw');
}

export function invalidateScheduleCache(): void {
  sharedCache.delete('event_schedule');
}

export function invalidateMealSlotsCache(): void {
  sharedCache.delete('meal_slots');
}

export function invalidateAnnouncementsCache(): void {
  sharedCache.delete('announcements');
}

export function invalidateAllSharedCaches(): void {
  sharedCache.clear();
}

function escapePostgrestIlike(raw: string): string {
  return raw.replace(/[\\%_*(),]/g, (ch) => `\\${ch}`);
}

/**
 * Targeted indexed user lookup by email, username, or participant_code.
 * Replaces full-table users scans under high traffic.
 */
export async function findUserByIdentifier(identifier: string): Promise<DbUserRow | null> {
  const clean = identifier.trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  const upper = clean.toUpperCase();
  const ilikeEscaped = escapePostgrestIlike(lower);

  const exact = await sbSelectSingle<DbUserRow>(
    'users',
    `or=(email.eq.${encodeURIComponent(lower)},username.eq.${encodeURIComponent(lower)},participant_code.eq.${encodeURIComponent(upper)})&select=*`
  );
  if (exact) return exact;

  return sbSelectSingle<DbUserRow>(
    'users',
    `or=(email.ilike.${encodeURIComponent(ilikeEscaped)},username.ilike.${encodeURIComponent(ilikeEscaped)},participant_code.ilike.${encodeURIComponent(ilikeEscaped)})&select=*`
  );
}

/**
 * Targeted team lookup by numeric ID, TEAM-<id>, or team_code.
 */
export async function findTeamByCodeOrId(codeOrId: string): Promise<DbTeamRow | null> {
  const clean = codeOrId.trim();
  if (!clean) return null;
  const upper = clean.toUpperCase();
  const numMatch = upper.match(/^(?:TEAM-)?(\d+)$/);
  if (numMatch) {
    return sbSelectSingle<DbTeamRow>(
      'teams',
      `or=(team_id.eq.${numMatch[1]},team_code.eq.${encodeURIComponent(upper)})&select=*`
    );
  }
  return sbSelectSingle<DbTeamRow>(
    'teams',
    `team_code=eq.${encodeURIComponent(upper)}&select=*`
  );
}

/**
 * Exact Team Code lookup (used by participants joining via shared code).
 */
export async function findTeamByCode(teamCode: string): Promise<DbTeamRow | null> {
  const clean = teamCode.trim().toUpperCase();
  if (!clean || !clean.startsWith('HU27-')) return null;
  return sbSelectSingle<DbTeamRow>(
    'teams',
    `team_code=eq.${encodeURIComponent(clean)}&select=*`
  );
}

/**
 * Generates a unique, collision-checked Team Code on the backend.
 */
export async function generateUniqueTeamCode(teamName: string): Promise<string> {
  const prefix =
    teamName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 5) || 'SQUAD';
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const candidate = `HU27-${prefix}-${suffix}`;
    const existing = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_code=eq.${encodeURIComponent(candidate)}&select=team_id`
    );
    if (!existing) return candidate;
  }
  return `HU27-${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function buildTeamGmailInviteUrls(params: {
  toEmail: string;
  teamName: string;
  teamCode: string;
  leaderName: string;
  memberName?: string;
  portalUrl?: string;
}): { gmailComposeUrl: string; mailtoUrl: string } {
  const greeting = params.memberName?.trim() ? `Hi ${params.memberName.trim()},` : 'Hi there,';
  const portalLine = params.portalUrl ? ` at ${params.portalUrl}` : '';
  const subject = `Join Team ${params.teamName} for HACKUTSAV '27 (Code: ${params.teamCode})`;
  const body = [
    greeting,
    '',
    `${params.leaderName} has invited you to join team "${params.teamName}" for HACKUTSAV '27.`,
    '',
    `Team Code: ${params.teamCode}`,
    '',
    'How to join:',
    `1. Register or sign in on the HACKUTSAV '27 Participant Portal${portalLine}.`,
    '2. Open the "My Team" page from the sidebar.',
    `3. Select "Join Team" and enter the Team Code: ${params.teamCode}`,
    '',
    "See you at HACKUTSAV '27!",
  ].join('\n');

  const gmailParams = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: params.toEmail,
    su: subject,
    body,
  });
  const mailtoParams = new URLSearchParams({
    subject,
    body,
  });

  return {
    gmailComposeUrl: `https://mail.google.com/mail/?${gmailParams.toString()}`,
    mailtoUrl: `mailto:${encodeURIComponent(params.toEmail)}?${mailtoParams.toString().replace(/\+/g, '%20')}`,
  };
}

// ============================================================================
// DB ROW TYPES
// ============================================================================

export interface DbUserRow {
  user_id: number;
  role: 'participant' | 'volunteer' | 'admin';
  first_name: string;
  last_name: string;
  email: string;
  contact_number: string | null;
  college_name: string | null;
  address: string | null;
  created_at: string;
  participant_code: string | null;
  username: string | null;
  password_hash: string | null;
  must_change_password: boolean;
  last_login_at: string | null;
  display_role: string;
  branch: string;
  academic_year: string;
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  t_shirt_size: string;
  dietary_preference: string;
  skills: string[];
  bio: string;
  check_in_status: string;
  shift: string;
  zone: string;
  responsibilities: string[];
  active: boolean;
  avatar_storage_path: string | null;
  avatar_mime_type: string | null;
  avatar_updated_at: string | null;
  has_custom_avatar: boolean;
}

export interface DbTeamRow {
  team_id: number;
  team_name: string;
  domain_theme: string | null;
  project_name: string | null;
  team_leader_id: number;
  team_size: number;
  created_at: string;
  team_code: string | null;
  project_summary: string;
  repo_url: string;
  registration_status: RegistrationStatus;
  payment_status: 'Verified' | 'Pending' | 'Failed' | 'Rejected' | 'Refunded';
  table_number: string;
  mentor_assigned: string;
  max_members: number;
}

export interface DbTeamMemberRow {
  team_member_id: number;
  team_id: number;
  user_id: number | null;
  invited_email: string;
  invite_status: 'pending' | 'accepted' | 'declined';
  joined_at: string | null;
  member_code: string | null;
  member_name: string;
  member_role: string;
  phone: string;
  college: string;
  branch: string;
  is_leader: boolean;
}

export interface DbPaymentRow {
  payment_id: number;
  team_id: number;
  payer_name: string;
  member_count: number;
  amount: number;
  upi_or_transaction_id: string;
  utr_number: string;
  payment_date: string;
  verification_status: 'pending' | 'verified' | 'rejected' | 'failed' | 'refunded';
  payment_code: string | null;
  participant_id: number | null;
  currency: string;
  method: string;
  note: string;
  verified_by_admin_id: number | null;
  verified_by_label: string;
}

export interface DbTicketRow {
  user_id: number;
  unique_code: string;
  team_id: number | null;
  payment_id: number | null;
  entry_status: 'pending' | 'not_checked_in' | 'pre_verified' | 'checked_in' | 'revoked';
  issued_at: string;
  pass_type: string;
  seat_zone: string;
  qr_payload: string;
  registration_status: RegistrationStatus;
  gate_pass_pin: string;
  checked_in_at: string | null;
}

export interface DbMealSlotRow {
  meal_slot_id: number;
  meal_type: string;
  meal_date: string;
  window_start: string;
  window_end: string;
  slot_code: string | null;
  day_label: string;
  time_label: string;
  venue: string;
  menu: string[];
}

export interface DbEventConfigRow {
  id: number;
  event_name: string;
  tagline: string;
  timezone: string;
  registration_open_iso: string;
  registration_close_iso: string;
  hackathon_start_iso: string;
  prize_highlight: string;
  venue: string;
  upi_id: string;
  fee_per_team: number;
  organizers: OrganizerContact[];
}

export interface DbEventTimerRow {
  id: number;
  duration_seconds: number;
  remaining_seconds: number;
  remaining_seconds_at_update: number;
  status: 'idle' | 'running' | 'paused' | 'completed';
  started_at: string | null;
  last_updated_at: string;
  updated_by: string;
}

export interface DbTimerAuditRow {
  id: number;
  audit_code: string | null;
  action: 'Started' | 'Stopped' | 'Resumed' | 'Reset' | 'Duration Changed';
  admin_username: string;
  detail: string;
  created_at: string;
}

export interface DbScheduleRow {
  id: number;
  schedule_code: string;
  day_label: string;
  date_label: string;
  time_label: string;
  end_time: string | null;
  title: string;
  description: string;
  venue: string;
  category: ScheduleItem['category'];
  progress: ScheduleItem['progress'];
  sort_order: number;
}

export interface DbAnnouncementRow {
  id: number;
  ann_code: string;
  title: string;
  message: string;
  author: string;
  priority: Announcement['priority'];
  category: string;
  display_timestamp: string | null;
  created_at: string;
}

export interface DbContactMessageRow {
  id: number;
  ticket_code: string;
  user_id: number | null;
  participant_code: string | null;
  sender_name: string | null;
  team_name: string | null;
  subject: string;
  category: ContactTicket['category'];
  message: string;
  status: ContactTicket['status'];
  reply: string | null;
  is_read: boolean;
  created_at_label: string | null;
  created_at: string;
}

export interface DbParticipantRequestRow {
  id: number;
  request_code: string;
  user_id: number | null;
  participant_code: string;
  participant_name: string;
  team_id: number | null;
  team_name: string;
  category: ParticipantRequest['category'];
  message: string;
  status: ParticipantRequest['status'];
  admin_note: string | null;
  submitted_at_label: string | null;
  created_at: string;
}

export interface DbPaymentAuditRow {
  audit_id: number;
  audit_code: string | null;
  payment_id: number;
  payment_code: string;
  previous_status: string;
  new_status: string;
  admin_username: string;
  evidence_note: string;
  created_at: string;
}

export interface DbGatewayAccountRow {
  gateway_id: number;
  gateway_code: string;
  email: string;
  display_name: string | null;
  provider: 'local' | 'google';
  google_sub: string | null;
  password_hash: string | null;
  accepted_terms_at: string;
  last_login_at: string | null;
  created_at: string;
}

export interface DbSessionRow {
  token_hash: string;
  role: 'admin' | 'volunteer' | 'participant' | 'gateway';
  subject_id: string;
  user_id: number | null;
  expires_at: string;
}

// ============================================================================
// HELPERS & FORMATTERS
// ============================================================================

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createAvatarSvg(nameOrInitials: string, accent = '#B5122A'): string {
  const parts = String(nameOrInitials || 'HU')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const rawInitials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'HU').toUpperCase();
  const initials = escapeXml(rawInitials || 'HU');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
    <defs>
      <radialGradient id="g" cx="50%" cy="35%" r="70%">
        <stop offset="0%" stop-color="#300009"/>
        <stop offset="100%" stop-color="#050506"/>
      </radialGradient>
    </defs>
    <rect width="160" height="160" fill="url(#g)"/>
    <circle cx="80" cy="80" r="70" fill="none" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.85"/>
    <circle cx="80" cy="80" r="61" fill="none" stroke="rgba(216,210,197,0.22)" stroke-width="1" stroke-dasharray="7 5"/>
    <text x="80" y="92" text-anchor="middle" font-family="Orbitron, sans-serif" font-size="42" font-weight="700" fill="#D8D2C5" letter-spacing="2">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function fullNameOf(u: Pick<DbUserRow, 'first_name' | 'last_name'>): string {
  return `${u.first_name || ''} ${u.last_name || ''}`.trim() || 'USER';
}

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Participant', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export function participantCodeOf(u: DbUserRow): string {
  return u.participant_code || `HU27-P-${String(u.user_id).padStart(4, '0')}`;
}

export function teamIdStringOf(t: DbTeamRow): string {
  return `TEAM-${t.team_id}`;
}

export function teamCodeOf(t: DbTeamRow): string {
  return t.team_code || `HU27-T${t.team_id}`;
}

export function resolveAvatarUrl(u: DbUserRow, crimsonAccent = true): string {
  if (u.has_custom_avatar && u.avatar_storage_path) {
    const code = participantCodeOf(u);
    const ver = u.avatar_updated_at ? String(Date.parse(u.avatar_updated_at)) : '1';
    return `/api/avatars/${encodeURIComponent(code)}?v=${encodeURIComponent(ver)}`;
  }
  return createAvatarSvg(fullNameOf(u), crimsonAccent ? '#B5122A' : '#D8D2C5');
}

export function mapDbPaymentStatusToUi(
  s: DbPaymentRow['verification_status']
): 'Verified' | 'Pending' | 'Failed' | 'Rejected' | 'Refunded' {
  if (s === 'verified') return 'Verified';
  if (s === 'rejected') return 'Rejected';
  if (s === 'failed') return 'Failed';
  if (s === 'refunded') return 'Refunded';
  return 'Pending';
}

export function mapDbPaymentStatusToParticipant(s: DbPaymentRow['verification_status']): PaymentStatus {
  if (s === 'verified') return 'Verified';
  if (s === 'rejected' || s === 'failed') return 'Rejected';
  return 'Pending';
}

export function mapUiPaymentStatusToDb(
  s: string
): 'pending' | 'verified' | 'rejected' | 'failed' | 'refunded' {
  const lower = s.toLowerCase();
  if (lower === 'verified') return 'verified';
  if (lower === 'rejected') return 'rejected';
  if (lower === 'failed') return 'failed';
  if (lower === 'refunded') return 'refunded';
  return 'pending';
}

export function computeLiveTimerSnapshot(
  timerRow: DbEventTimerRow,
  auditRows: DbTimerAuditRow[],
  nowMs = Date.now()
): SharedEventTimer {
  const base: SharedEventTimer = {
    durationSeconds: timerRow.duration_seconds,
    remainingSeconds: timerRow.remaining_seconds,
    remainingSecondsAtUpdate: timerRow.remaining_seconds_at_update,
    status: timerRow.status,
    startedAt: timerRow.started_at,
    lastUpdatedAt: timerRow.last_updated_at,
    updatedBy: timerRow.updated_by,
    serverTimeMs: nowMs,
    auditLog: auditRows.map((a) => ({
      id: a.audit_code || `TMR-${a.id}`,
      action: a.action,
      adminUsername: a.admin_username,
      timestamp: a.created_at,
      detail: a.detail,
    })),
  };

  if (base.status !== 'running') {
    return {
      ...base,
      remainingSeconds: Math.max(0, Math.floor(base.remainingSecondsAtUpdate)),
      serverTimeMs: nowMs,
    };
  }
  const elapsedSec = Math.max(0, (nowMs - Date.parse(base.lastUpdatedAt)) / 1000);
  const remaining = Math.max(0, Math.floor(base.remainingSecondsAtUpdate - elapsedSec));
  return {
    ...base,
    remainingSeconds: remaining,
    status: remaining === 0 ? 'completed' : 'running',
    serverTimeMs: nowMs,
  };
}

export async function getLiveEventTimer(): Promise<SharedEventTimer> {
  const cached = await sharedCache.getOrLoad(
    'event_timer_raw',
    env.timerCacheTtlMs,
    async () => {
      const [timerRow, auditRows] = await Promise.all([
        sbSelectSingle<DbEventTimerRow>('event_timer', 'id=eq.1&select=*'),
        sbSelect<DbTimerAuditRow>('timer_audit_logs', 'select=*&order=id.desc&limit=50'),
      ]);
      if (!timerRow) {
        throw new Error('event_timer singleton row missing in Supabase.');
      }
      return { timerRow, auditRows };
    }
  );
  return computeLiveTimerSnapshot(cached.timerRow, cached.auditRows);
}

export async function getEventConfig(): Promise<{
  config: EventConfig;
  upiId: string;
  feePerTeam: number;
  organizers: OrganizerContact[];
}> {
  return sharedCache.getOrLoad('event_config', env.sharedCacheTtlMs * 5, async () => {
    const row = await sbSelectSingle<DbEventConfigRow>('event_config', 'id=eq.1&select=*');
    if (!row) {
      throw new Error('event_config singleton row missing in Supabase.');
    }
    return {
      config: {
        eventName: row.event_name,
        tagline: row.tagline,
        timezone: row.timezone,
        registrationOpenISO: row.registration_open_iso,
        registrationCloseISO: row.registration_close_iso,
        hackathonStartISO: row.hackathon_start_iso,
        prizeHighlight: row.prize_highlight,
        venue: row.venue,
      },
      upiId: row.upi_id,
      feePerTeam: row.fee_per_team,
      organizers:
        Array.isArray(row.organizers) && row.organizers.length > 0
          ? row.organizers
          : DEFAULT_ORGANIZERS,
    };
  });
}

export function getCachedScheduleRows(): Promise<DbScheduleRow[]> {
  return sharedCache.getOrLoad('event_schedule', env.sharedCacheTtlMs, () =>
    sbSelect<DbScheduleRow>('event_schedule', 'select=*&order=sort_order.asc,id.asc')
  );
}

export function getCachedMealSlotRows(): Promise<DbMealSlotRow[]> {
  return sharedCache.getOrLoad('meal_slots', env.sharedCacheTtlMs * 5, () =>
    sbSelect<DbMealSlotRow>('meal_slots', 'select=*&order=meal_slot_id.asc')
  );
}

export function getCachedAnnouncementRows(): Promise<DbAnnouncementRow[]> {
  return sharedCache.getOrLoad('announcements', env.sharedCacheTtlMs, () =>
    sbSelect<DbAnnouncementRow>('announcements', 'select=*&order=id.desc')
  );
}

export function sanitizeVolunteer(u: DbUserRow): VolunteerProfile {
  return {
    id: participantCodeOf(u),
    username: u.username || u.email,
    name: fullNameOf(u).toUpperCase(),
    role: u.display_role || 'CREW OPERATIVE',
    email: u.email,
    phone: u.contact_number || '+91 98000 00000',
    responsibilities: Array.isArray(u.responsibilities) ? u.responsibilities : [],
    shift: u.shift || 'SHIFT A (07:30 AM – 07:30 PM IST)',
    zone: u.zone || 'MAIN INNOVATION ARENA',
    bio: u.bio || '',
    avatarUrl: resolveAvatarUrl(u, u.active),
    hasCustomAvatar: Boolean(u.has_custom_avatar),
    active: Boolean(u.active),
    createdAt: u.created_at,
    lastLoginAt: u.last_login_at,
  };
}

export function sanitizeAdmin(u: DbUserRow): AdminProfile {
  return {
    username: u.username || 'hackutsavadmin',
    name: fullNameOf(u).toUpperCase(),
    role: u.display_role || 'CHIEF EVENT ADMINISTRATOR',
    email: u.email,
    phone: u.contact_number || '',
    mustChangePassword: Boolean(u.must_change_password),
    lastLoginAt: u.last_login_at,
  };
}

// ============================================================================
// BOOTSTRAP INITIAL CONFIGURATION & ADMIN ACCOUNT IN SUPABASE
// ============================================================================

const DEFAULT_ORGANIZERS: OrganizerContact[] = [
  {
    name: 'Siddharth Menon',
    role: 'Lead Event Commander',
    phone: '+91 98111 22334',
    email: 'command@hackutsav27.in',
    availability: '08:00 – 23:00 IST',
  },
  {
    name: 'Kavya Deshmukh',
    role: 'Registrations & Finance Desk',
    phone: '+91 98222 44556',
    email: 'registrations@hackutsav27.in',
    availability: '09:00 – 21:00 IST',
  },
  {
    name: 'Arjun Malhotra',
    role: 'Technical & Mentor Ops',
    phone: '+91 98333 66778',
    email: 'techops@hackutsav27.in',
    availability: '24/7 During Event',
  },
];

let bootstrapped = false;
let bootstrapPromise: Promise<void> | null = null;

export async function bootstrapSupabaseStore(): Promise<void> {
  if (bootstrapped) return;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = runBootstrap().finally(() => {
    bootstrapPromise = null;
  });
  return bootstrapPromise;
}

async function runBootstrap(): Promise<void> {
  if (bootstrapped) return;

  // 1. event_config
  const existingCfg = await sbSelectSingle<DbEventConfigRow>('event_config', 'id=eq.1&select=id');
  if (!existingCfg) {
    await sbInsert(
      'event_config',
      {
        id: 1,
        event_name: "HACKUTSAV '27",
        tagline: 'NEXT ERA HACKATHON',
        timezone: 'Asia/Kolkata',
        registration_open_iso: '2027-01-01T00:00:00+05:30',
        registration_close_iso: '2027-02-14T23:59:59+05:30',
        hackathon_start_iso: '2027-02-19T09:00:00+05:30',
        prize_highlight: '24 HRS - 24,000/-',
        venue: 'Main Innovation Arena, Tech Campus Block-A',
        upi_id: 'hackutsav27@okaxis',
        fee_per_team: 800,
        organizers: DEFAULT_ORGANIZERS,
      },
      { upsert: true, onConflict: 'id' }
    );
  }

  // 2. event_timer
  const existingTimer = await sbSelectSingle<DbEventTimerRow>('event_timer', 'id=eq.1&select=id');
  if (!existingTimer) {
    await sbInsert(
      'event_timer',
      {
        id: 1,
        duration_seconds: 45 * 3600,
        remaining_seconds: 45 * 3600,
        remaining_seconds_at_update: 45 * 3600,
        status: 'idle',
        started_at: null,
        last_updated_at: new Date().toISOString(),
        updated_by: 'SYSTEM BOOTSTRAP',
      },
      { upsert: true, onConflict: 'id' }
    );
    await sbInsert('timer_audit_logs', {
      audit_code: 'TMR-001',
      action: 'Duration Changed',
      admin_username: 'SYSTEM',
      detail: 'Initialized default shared hackathon timer to 45 HOURS.',
    });
  }

  // 3. Initial admin account
  const existingAdmin = await sbSelectSingle<DbUserRow>(
    'users',
    'role=eq.admin&select=user_id&limit=1'
  );
  if (!existingAdmin) {
    const adminUser = (process.env.HACKUTSAV_ADMIN_USER || 'hackutsavadmin').trim();
    const adminPass = process.env.HACKUTSAV_ADMIN_BOOTSTRAP_PASS || 'hackutsav2027';
    await sbInsert('users', {
      role: 'admin',
      first_name: 'HACKUTSAV',
      last_name: 'COMMAND ADMIN',
      email: 'admin@hackutsav27.in',
      contact_number: '+91 98100 00027',
      participant_code: 'ADMIN-001',
      username: adminUser,
      password_hash: await hashPasswordArgon2id(adminPass),
      must_change_password: true,
      display_role: 'CHIEF EVENT ADMINISTRATOR',
      active: true,
    });
  }

  // 4. Default schedule (only if empty)
  const existingSchedule = await sbSelect<DbScheduleRow>('event_schedule', 'select=id&limit=1');
  if (existingSchedule.length === 0) {
    await sbInsert('event_schedule', [
      {
        schedule_code: 'SCH-01',
        day_label: 'DAY 01',
        date_label: '19 FEB 2027',
        time_label: '08:00 AM',
        end_time: '09:30 AM',
        title: 'Gate Check-In & Hardware Kit Issue',
        description: 'QR pass verification, biometric wristband sync, and workspace bay allocation.',
        venue: 'Atrium Command Desk',
        category: 'Check-In',
        progress: 'next',
        sort_order: 1,
      },
      {
        schedule_code: 'SCH-02',
        day_label: 'DAY 01',
        date_label: '19 FEB 2027',
        time_label: '09:30 AM',
        end_time: '10:30 AM',
        title: 'Opening Keynote & Problem Track Lock',
        description: 'Official briefing, track rules, API sponsor credits release, and countdown start.',
        venue: 'Main Innovation Arena',
        category: 'Ceremony',
        progress: 'upcoming',
        sort_order: 2,
      },
      {
        schedule_code: 'SCH-03',
        day_label: 'DAY 01',
        date_label: '19 FEB 2027',
        time_label: '10:30 AM',
        end_time: '04:00 PM',
        title: '24-Hour Build Sprint Commences',
        description: 'Hacking officially begins. Repository initialization and baseline architecture commit.',
        venue: 'Sector A & Sector B Bays',
        category: 'Coding',
        progress: 'upcoming',
        sort_order: 3,
      },
      {
        schedule_code: 'SCH-04',
        day_label: 'DAY 01',
        date_label: '19 FEB 2027',
        time_label: '04:00 PM',
        end_time: '06:00 PM',
        title: 'Checkpoint 01 — Mentor Architecture Review',
        description: '15-minute technical validation with assigned domain mentors.',
        venue: 'Sector B Mentoring Bays',
        category: 'Mentoring',
        progress: 'upcoming',
        sort_order: 4,
      },
      {
        schedule_code: 'SCH-05',
        day_label: 'DAY 01',
        date_label: '19 FEB 2027',
        time_label: '11:30 PM',
        end_time: '01:00 AM',
        title: 'Midnight Prototype Audit & Energy Boost',
        description: 'Mid-sprint stability check and late-night refueling distribution.',
        venue: 'Central Hub',
        category: 'Break',
        progress: 'upcoming',
        sort_order: 5,
      },
      {
        schedule_code: 'SCH-06',
        day_label: 'DAY 02',
        date_label: '20 FEB 2027',
        time_label: '09:00 AM',
        end_time: '10:30 AM',
        title: 'Code Freeze & Final Submission Portal Lock',
        description: 'Final Git commit hash locked; demo video & pitch deck uploaded.',
        venue: 'Submission Console',
        category: 'Coding',
        progress: 'upcoming',
        sort_order: 6,
      },
      {
        schedule_code: 'SCH-07',
        day_label: 'DAY 02',
        date_label: '20 FEB 2027',
        time_label: '10:30 AM',
        end_time: '01:00 PM',
        title: 'Grand Jury Demo & Prize Ceremony',
        description: 'Top finalist live pitches, winner announcement, and 24,000/- prize handover.',
        venue: 'Main Innovation Arena',
        category: 'Judging',
        progress: 'upcoming',
        sort_order: 7,
      },
    ]);
  }

  // 5. Default meal_slots (only if empty)
  const existingMeals = await sbSelect<DbMealSlotRow>('meal_slots', 'select=meal_slot_id&limit=1');
  if (existingMeals.length === 0) {
    await sbInsert('meal_slots', [
      {
        slot_code: 'FOOD-01',
        meal_type: 'Breakfast',
        meal_date: '2027-02-19',
        window_start: '08:15:00',
        window_end: '09:15:00',
        day_label: '19 FEB 2027 (DAY 01)',
        time_label: '08:15 AM – 09:15 AM',
        venue: 'Refuel Deck — Ground Concourse',
        menu: ['Masala Poha & Sprouts', 'Idli Sambar', 'Artisan Filter Coffee / Chai', 'Fresh Fruit Cup'],
      },
      {
        slot_code: 'FOOD-02',
        meal_type: 'Lunch',
        meal_date: '2027-02-19',
        window_start: '13:00:00',
        window_end: '14:15:00',
        day_label: '19 FEB 2027 (DAY 01)',
        time_label: '01:00 PM – 02:15 PM',
        venue: 'Refuel Deck — Ground Concourse',
        menu: ['Jeera Pulao & Dal Tadka', 'Paneer / Chicken Kadai', 'Tandoori Roti', 'Mint Raita & Gulab Jamun'],
      },
      {
        slot_code: 'FOOD-03',
        meal_type: 'High Tea',
        meal_date: '2027-02-19',
        window_start: '17:30:00',
        window_end: '18:15:00',
        day_label: '19 FEB 2027 (DAY 01)',
        time_label: '05:30 PM – 06:15 PM',
        venue: 'Bay Corridor Station',
        menu: ['Crispy Samosa & Chutney', 'Grilled Veg Sandwich', 'Cold Brew & Ginger Tea'],
      },
      {
        slot_code: 'FOOD-04',
        meal_type: 'Dinner',
        meal_date: '2027-02-19',
        window_start: '20:30:00',
        window_end: '21:45:00',
        day_label: '19 FEB 2027 (DAY 01)',
        time_label: '08:30 PM – 09:45 PM',
        venue: 'Refuel Deck — Ground Concourse',
        menu: ['Hakka Noodles & Manchurian', 'Herb Rice & Makhani Gravy', 'Garlic Naan', 'Brownie'],
      },
      {
        slot_code: 'FOOD-05',
        meal_type: 'Midnight Fuel',
        meal_date: '2027-02-20',
        window_start: '00:30:00',
        window_end: '01:30:00',
        day_label: '20 FEB 2027 (DAY 02)',
        time_label: '12:30 AM – 01:30 AM',
        venue: 'Arena Coffee Bar',
        menu: ['Double Espresso Shots', 'Protein Bars', 'Hot Cup Noodles', 'Dark Chocolate'],
      },
      {
        slot_code: 'FOOD-06',
        meal_type: 'Breakfast',
        meal_date: '2027-02-20',
        window_start: '07:45:00',
        window_end: '08:45:00',
        day_label: '20 FEB 2027 (DAY 02)',
        time_label: '07:45 AM – 08:45 AM',
        venue: 'Refuel Deck — Ground Concourse',
        menu: ['Aloo Paratha & Curd', 'Upma', 'Hot Masala Chai & Juice'],
      },
    ]);
  }

  // 6. Default announcements (only if empty)
  const existingAnn = await sbSelect<DbAnnouncementRow>('announcements', 'select=id&limit=1');
  if (existingAnn.length === 0) {
    await sbInsert('announcements', [
      {
        ann_code: 'ANN-01',
        title: 'REGISTRATION WINDOW & TEAM ROSTER LOCK',
        message:
          'Registration window runs Jan 01 – Feb 14, 2027 (45 days). Ensure all team member profiles and GitHub handles are finalized before Feb 14, 23:59 IST.',
        author: 'HACKUTSAV COMMAND',
        priority: 'critical',
        category: 'TIMELINE',
        display_timestamp: 'SYSTEM LAUNCH',
      },
      {
        ann_code: 'ANN-02',
        title: '24 HRS — 24,000/- PRIZE POOL BREAKDOWN PUBLISHED',
        message:
          'Grand Winner takes 24,000/- direct cash bounty plus cloud credits and fast-track incubation interviews.',
        author: 'JURY & PARTNERS',
        priority: 'normal',
        category: 'AWARDS',
        display_timestamp: 'SYSTEM LAUNCH',
      },
    ]);
  }

  bootstrapped = true;
}

// ============================================================================
// PAYLOAD BUILDERS (PARTICIPANT / VOLUNTEER / ADMIN)
// ============================================================================

export async function buildParticipantDashboardPayload(
  userId: number
): Promise<DashboardPayload | null> {
  const user = await sbSelectSingle<DbUserRow>(
    'users',
    `user_id=eq.${userId}&role=eq.participant&select=*`
  );
  if (!user) return null;

  const [
    cfgData,
    timer,
    ticketRow,
    memberRows,
    scheduleRows,
    bookmarkRows,
    mealRows,
    mealPrefRows,
    redemptionRows,
    annRows,
    readRows,
    contactRows,
    requestRows,
  ] = await Promise.all([
    getEventConfig(),
    getLiveEventTimer(),
    sbSelectSingle<DbTicketRow>('tickets', `user_id=eq.${userId}&select=*`),
    sbSelect<DbTeamMemberRow>('team_members', `user_id=eq.${userId}&select=*`),
    getCachedScheduleRows(),
    sbSelect<{ schedule_id: number }>('user_schedule_bookmarks', `user_id=eq.${userId}&select=schedule_id`),
    getCachedMealSlotRows(),
    sbSelect<{ meal_slot_id: number; confirmed: boolean }>(
      'user_meal_preferences',
      `user_id=eq.${userId}&select=meal_slot_id,confirmed`
    ),
    sbSelect<{ meal_slot_id: number }>('meal_redemptions', `user_id=eq.${userId}&select=meal_slot_id`),
    getCachedAnnouncementRows(),
    sbSelect<{ announcement_id: number }>('user_announcement_reads', `user_id=eq.${userId}&select=announcement_id`),
    sbSelect<DbContactMessageRow>('contact_messages', `user_id=eq.${userId}&select=*&order=id.desc`),
    sbSelect<DbParticipantRequestRow>('participant_requests', `user_id=eq.${userId}&select=*&order=id.desc`),
  ]);

  const acceptedMemberRow =
    memberRows.find((m) => m.invite_status === 'accepted' || m.is_leader) ?? null;
  const pendingMemberRow = !acceptedMemberRow
    ? memberRows.find((m) => m.invite_status === 'pending') ?? null
    : null;

  let teamId: number | null = ticketRow?.team_id ?? acceptedMemberRow?.team_id ?? null;
  if (!teamId && !pendingMemberRow) {
    const ledTeam = await sbSelectSingle<DbTeamRow>('teams', `team_leader_id=eq.${userId}&select=team_id`);
    teamId = ledTeam?.team_id ?? null;
  }

  let teamRow: DbTeamRow | null = null;
  let allTeamMembers: DbTeamMemberRow[] = [];
  let teamPayments: DbPaymentRow[] = [];
  let myPendingJoin: MyPendingTeamJoin | null = null;

  if (teamId) {
    const [tRow, tMems, tPays] = await Promise.all([
      sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${teamId}&select=*`),
      sbSelect<DbTeamMemberRow>('team_members', `team_id=eq.${teamId}&select=*&order=is_leader.desc,team_member_id.asc`),
      sbSelect<DbPaymentRow>('payments', `team_id=eq.${teamId}&select=*&order=payment_id.desc`),
    ]);
    teamRow = tRow;
    allTeamMembers = tMems;
    teamPayments = tPays;
  } else if (pendingMemberRow) {
    const pendingTeam = await sbSelectSingle<DbTeamRow>(
      'teams',
      `team_id=eq.${pendingMemberRow.team_id}&select=team_id,team_code,team_name,domain_theme`
    );
    if (pendingTeam) {
      myPendingJoin = {
        teamId: teamIdStringOf(pendingTeam),
        teamCode: teamCodeOf(pendingTeam),
        teamName: pendingTeam.team_name,
        domain: pendingTeam.domain_theme || '',
        requestedAt: pendingMemberRow.joined_at || user.created_at,
      };
    }
  }

  const memberUserIds = allTeamMembers.map((m) => m.user_id).filter((id): id is number => typeof id === 'number');
  const memberUsers =
    memberUserIds.length > 0
      ? await sbSelect<DbUserRow>('users', `user_id=in.(${memberUserIds.join(',')})&select=*`)
      : [];
  const memberUserMap = new Map(memberUsers.map((u) => [u.user_id, u]));

  const pCode = participantCodeOf(user);
  const participant: Participant = {
    id: pCode,
    name: fullNameOf(user).toUpperCase(),
    role: user.display_role || 'PARTICIPANT',
    email: user.email,
    phone: user.contact_number || '',
    college: user.college_name || '',
    branch: user.branch || '',
    year: user.academic_year || '',
    github: user.github_url || '',
    linkedin: user.linkedin_url || '',
    portfolio: user.portfolio_url || '',
    tShirtSize: (['S', 'M', 'L', 'XL', 'XXL'].includes(user.t_shirt_size)
      ? user.t_shirt_size
      : 'L') as Participant['tShirtSize'],
    dietaryPreference: (['Veg', 'Non-Veg', 'Vegan', 'Jain'].includes(user.dietary_preference)
      ? user.dietary_preference
      : 'Veg') as Participant['dietaryPreference'],
    skills: Array.isArray(user.skills) ? user.skills : [],
    avatarUrl: resolveAvatarUrl(user, true),
    hasCustomAvatar: Boolean(user.has_custom_avatar),
    bio: user.bio || '',
    checkInStatus: (['Not Checked In', 'Pre-Verified', 'Checked In'].includes(user.check_in_status)
      ? user.check_in_status
      : 'Not Checked In') as Participant['checkInStatus'],
  };

  const confirmedTeamMembers = allTeamMembers.filter(
    (m) => m.invite_status === 'accepted' || m.is_leader
  );
  const pendingRequestsForLeader: PendingJoinRequest[] =
    teamRow && teamRow.team_leader_id === userId
      ? allTeamMembers
          .filter((m) => m.invite_status === 'pending' && !m.is_leader && m.user_id !== null)
          .map((m) => {
            const linkedUser = m.user_id ? memberUserMap.get(m.user_id) : undefined;
            const reqName = linkedUser ? fullNameOf(linkedUser) : m.member_name || m.invited_email;
            const reqCode = linkedUser
              ? participantCodeOf(linkedUser)
              : m.member_code || `REQ-${m.team_member_id}`;
            return {
              requestId: m.team_member_id,
              participantId: reqCode,
              name: reqName,
              email: linkedUser?.email || m.invited_email,
              college: linkedUser?.college_name || m.college || '',
              branch: linkedUser?.branch || m.branch || '',
              avatarUrl: linkedUser
                ? resolveAvatarUrl(linkedUser, false)
                : createAvatarSvg(reqName, '#D8D2C5'),
              requestedAt: m.joined_at || user.created_at,
            };
          })
      : [];

  const teamInfo: TeamInfo = teamRow
    ? {
        id: teamIdStringOf(teamRow),
        teamCode: teamCodeOf(teamRow),
        name: teamRow.team_name,
        domain: teamRow.domain_theme || '',
        projectName: teamRow.project_name || '',
        projectSummary: teamRow.project_summary || '',
        repoUrl: teamRow.repo_url || '',
        maxMembers: resolveTeamMemberCap(teamRow),
        tableNumber: teamRow.table_number || 'PENDING BAY',
        mentorAssigned: teamRow.mentor_assigned || 'Pending Assignment',
        members: confirmedTeamMembers.map((m) => {
          const linkedUser = m.user_id ? memberUserMap.get(m.user_id) : undefined;
          const mName = linkedUser ? fullNameOf(linkedUser) : m.member_name || m.invited_email;
          const mCode = linkedUser
            ? participantCodeOf(linkedUser)
            : m.member_code || `INV-${m.team_member_id}`;
          return {
            id: mCode,
            name: mName,
            role: linkedUser?.display_role || m.member_role || 'Core Developer',
            email: linkedUser?.email || m.invited_email,
            avatarUrl: linkedUser
              ? resolveAvatarUrl(linkedUser, m.is_leader)
              : createAvatarSvg(mName, m.is_leader ? '#B5122A' : '#D8D2C5'),
            hasCustomAvatar: Boolean(linkedUser?.has_custom_avatar),
            isLeader: m.is_leader,
            status: 'Confirmed',
            skills: linkedUser && Array.isArray(linkedUser.skills) ? linkedUser.skills : ['Full-Stack'],
            college: linkedUser?.college_name || m.college || '',
            branch: linkedUser?.branch || m.branch || '',
            github: linkedUser?.github_url || '',
            bio: linkedUser?.bio || '',
          };
        }),
        pendingJoinRequests: pendingRequestsForLeader,
        myPendingJoin: null,
      }
    : {
        id: 'UNASSIGNED',
        teamCode: 'NO-TEAM',
        name: 'SOLO / UNASSIGNED',
        domain: 'UNASSIGNED',
        projectName: 'UNASSIGNED',
        projectSummary: '',
        repoUrl: '',
        maxMembers: 4,
        tableNumber: 'PENDING',
        mentorAssigned: 'Pending Assignment',
        members: [],
        pendingJoinRequests: [],
        myPendingJoin,
      };

  const latestPay = teamPayments[0];
  const paymentVerified = isTeamPaymentVerified(teamRow, latestPay);
  const resolvedUiPayStatus = resolveTeamPaymentStatus(teamRow, latestPay);
  const participantPayStatus: PaymentStatus =
    resolvedUiPayStatus === 'Verified'
      ? 'Verified'
      : resolvedUiPayStatus === 'Rejected' || resolvedUiPayStatus === 'Failed'
      ? 'Rejected'
      : 'Pending';

  let ticketInfo: TicketInfo | null = null;
  if (paymentVerified && teamRow) {
    const pName = fullNameOf(user);
    const activeTicket =
      ticketRow ??
      (await issueTicketForParticipant({
        userId,
        participantCode: pCode,
        participantName: pName,
        teamId: teamRow.team_id,
        paymentId: latestPay?.payment_id ?? null,
        seatZone: teamInfo.tableNumber,
        registrationStatus: teamRow.registration_status || 'Pending',
      }));
    ticketInfo = {
      participantId: pCode,
      ticketCode: activeTicket.unique_code,
      passType: activeTicket.pass_type,
      seatZone: activeTicket.seat_zone || teamInfo.tableNumber,
      qrPayload: ensureTicketQrPayload(activeTicket, pCode, pName),
      registrationStatus:
        teamRow.registration_status || activeTicket.registration_status || 'Pending',
      issuedAt: activeTicket.issued_at,
      gatePassPin: activeTicket.gate_pass_pin || '0000',
    };
  }

  const paymentInfo: PaymentInfo = {
    status: participantPayStatus,
    registrationStatus: teamRow?.registration_status || 'Pending',
    feePerTeam: cfgData.feePerTeam,
    currency: latestPay?.currency || 'INR',
    lastUpdated: latestPay?.payment_date || user.created_at,
    transactionRef: latestPay?.utr_number || 'AWAITING PAYMENT',
    upiId: cfgData.upiId,
    verifiedBy: latestPay?.verified_by_label || 'Pending Verification',
    history: teamPayments.map((p) => ({
      id: p.payment_code || `PAY-${p.payment_id}`,
      date: new Date(p.payment_date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      amount: Number(p.amount),
      currency: p.currency,
      method: p.method,
      transactionRef: p.utr_number,
      status: mapDbPaymentStatusToParticipant(p.verification_status),
      note: p.note,
    })),
  };

  const bookmarkedIds = new Set(bookmarkRows.map((b) => b.schedule_id));
  const schedule: ScheduleItem[] = scheduleRows.map((s) => ({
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
    bookmarked: bookmarkedIds.has(s.id),
  }));

  const prefMap = new Map(mealPrefRows.map((p) => [p.meal_slot_id, p.confirmed]));
  const redeemedSet = new Set(redemptionRows.map((r) => r.meal_slot_id));
  const foodSchedule: FoodItem[] = mealRows.map((m) => ({
    id: m.slot_code || `FOOD-${m.meal_slot_id}`,
    day: m.day_label || m.meal_date,
    mealType: m.meal_type as FoodItem['mealType'],
    time: m.time_label || `${m.window_start} – ${m.window_end}`,
    venue: m.venue || 'Refuel Deck',
    menu: Array.isArray(m.menu) ? m.menu : [],
    redeemed: redeemedSet.has(m.meal_slot_id),
    preferenceConfirmed: prefMap.has(m.meal_slot_id) ? Boolean(prefMap.get(m.meal_slot_id)) : true,
  }));

  const readIds = new Set(readRows.map((r) => r.announcement_id));
  const announcements: Announcement[] = annRows.map((a) => ({
    id: a.ann_code,
    title: a.title,
    message: a.message,
    author: a.author,
    priority: a.priority,
    timestamp:
      a.display_timestamp ||
      new Date(a.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    read: readIds.has(a.id),
    category: a.category,
  }));

  const contactTickets: ContactTicket[] = contactRows.map((c) => ({
    id: c.ticket_code,
    subject: c.subject,
    category: c.category,
    message: c.message,
    status: c.status,
    createdAt: c.created_at_label || c.created_at,
    reply: c.reply ?? undefined,
    senderName: c.sender_name ?? undefined,
    participantId: c.participant_code ?? pCode,
    teamName: c.team_name ?? teamInfo.name,
    read: c.is_read,
  }));

  const participantRequests: ParticipantRequest[] = requestRows.map((r) => ({
    id: r.request_code,
    participantId: r.participant_code,
    participantName: r.participant_name,
    teamId: r.team_id ? `TEAM-${r.team_id}` : teamInfo.id,
    teamName: r.team_name,
    category: r.category,
    message: r.message,
    submittedAt: r.submitted_at_label || r.created_at,
    status: r.status,
    adminNote: r.admin_note ?? undefined,
  }));

  return {
    authenticated: true,
    eventConfig: cfgData.config,
    eventTimer: timer,
    participant,
    team: teamInfo,
    ticket: ticketInfo,
    payment: paymentInfo,
    schedule,
    foodSchedule,
    announcements,
    contactTickets,
    participantRequests,
    organizers: cfgData.organizers,
  };
}

export async function buildTeamPaymentStatusPayload(userId: number): Promise<{
  condition: 'REGISTRATION_PENDING' | 'PAYMENT_PENDING' | 'REGISTRATION_COMPLETED_PAYMENT_SUCCESSFUL';
  statusLabel:
    | 'Registration Pending'
    | 'Payment Pending'
    | 'Registration Completed – Payment Successful';
  canDownloadReceipt: boolean;
  teamId: string;
  teamName: string;
  memberCount: number;
  payment: PaymentInfo;
  verifiedRecord: PaymentInfo['history'][number] | null;
} | null> {
  const dash = await buildParticipantDashboardPayload(userId);
  if (!dash) return null;

  const regDone = dash.payment.registrationStatus === 'Confirmed';
  const payVerified = dash.payment.status === 'Verified';
  const canDownloadReceipt = regDone && payVerified;

  const condition = canDownloadReceipt
    ? 'REGISTRATION_COMPLETED_PAYMENT_SUCCESSFUL'
    : !regDone
    ? 'REGISTRATION_PENDING'
    : 'PAYMENT_PENDING';

  const statusLabel = canDownloadReceipt
    ? 'Registration Completed – Payment Successful'
    : !regDone
    ? 'Registration Pending'
    : 'Payment Pending';

  const verifiedRecord = canDownloadReceipt
    ? dash.payment.history.find((h) => h.status === 'Verified') ?? null
    : null;

  return {
    condition,
    statusLabel,
    canDownloadReceipt,
    teamId: dash.team.id,
    teamName: dash.team.name,
    memberCount: Math.max(1, dash.team.members.length),
    payment: dash.payment,
    verifiedRecord,
  };
}

export async function buildTeamTicketsPayload(
  userId: number
): Promise<TeamTicketData | null> {
  const user = await sbSelectSingle<DbUserRow>(
    'users',
    `user_id=eq.${userId}&role=eq.participant&select=*`
  );
  if (!user) return null;

  const pCode = participantCodeOf(user);
  const [ticketRow, memberRows, ledTeam] = await Promise.all([
    sbSelectSingle<DbTicketRow>('tickets', `user_id=eq.${userId}&select=team_id`),
    sbSelect<DbTeamMemberRow>(
      'team_members',
      `user_id=eq.${userId}&select=team_id,invite_status,is_leader`
    ),
    sbSelectSingle<DbTeamRow>('teams', `team_leader_id=eq.${userId}&select=team_id`),
  ]);

  const acceptedMember =
    memberRows.find((m) => m.invite_status === 'accepted' || m.is_leader) ?? null;
  const teamId = ticketRow?.team_id ?? acceptedMember?.team_id ?? ledTeam?.team_id ?? null;
  if (!teamId) {
    return {
      currentParticipantId: pCode,
      paymentStatus: 'Pending',
      team: {
        id: 'UNASSIGNED',
        teamCode: 'NO-TEAM',
        name: 'SOLO / UNASSIGNED',
        domain: 'UNASSIGNED',
        projectName: 'UNASSIGNED',
        projectSummary: '',
        repoUrl: '',
        maxMembers: 4,
        tableNumber: 'PENDING',
        mentorAssigned: 'Pending Assignment',
        members: [],
      },
      passes: [],
    };
  }

  const [teamRow, allTeamMembers, teamPayments, existingTickets] = await Promise.all([
    sbSelectSingle<DbTeamRow>('teams', `team_id=eq.${teamId}&select=*`),
    sbSelect<DbTeamMemberRow>(
      'team_members',
      `team_id=eq.${teamId}&select=*&order=is_leader.desc,team_member_id.asc`
    ),
    sbSelect<DbPaymentRow>('payments', `team_id=eq.${teamId}&select=*&order=payment_id.desc&limit=1`),
    sbSelect<DbTicketRow>('tickets', `team_id=eq.${teamId}&select=*`),
  ]);

  if (!teamRow) return null;

  const memberUserIds = allTeamMembers
    .map((m) => m.user_id)
    .filter((id): id is number => typeof id === 'number');
  const memberUsers =
    memberUserIds.length > 0
      ? await sbSelect<DbUserRow>('users', `user_id=in.(${memberUserIds.join(',')})&select=*`)
      : [];
  const memberUserMap = new Map(memberUsers.map((u) => [u.user_id, u]));

  const members: TeamInfo['members'] = allTeamMembers.map((m) => {
    const linkedUser = m.user_id ? memberUserMap.get(m.user_id) : undefined;
    const mName = linkedUser ? fullNameOf(linkedUser) : m.member_name || m.invited_email;
    const mCode = linkedUser
      ? participantCodeOf(linkedUser)
      : m.member_code || `INV-${m.team_member_id}`;
    return {
      id: mCode,
      name: mName,
      role: linkedUser?.display_role || m.member_role || 'Core Developer',
      email: linkedUser?.email || m.invited_email,
      avatarUrl: linkedUser
        ? resolveAvatarUrl(linkedUser, m.is_leader)
        : createAvatarSvg(mName, m.is_leader ? '#B5122A' : '#D8D2C5'),
      hasCustomAvatar: Boolean(linkedUser?.has_custom_avatar),
      isLeader: m.is_leader,
      status: m.invite_status === 'accepted' ? 'Confirmed' : 'Pending',
      skills: linkedUser && Array.isArray(linkedUser.skills) ? linkedUser.skills : ['Full-Stack'],
      college: linkedUser?.college_name || m.college || '',
      branch: linkedUser?.branch || m.branch || '',
      github: linkedUser?.github_url || '',
      bio: linkedUser?.bio || '',
    };
  });

  const teamInfo: TeamInfo = {
    id: teamIdStringOf(teamRow),
    teamCode: teamCodeOf(teamRow),
    name: teamRow.team_name,
    domain: teamRow.domain_theme || '',
    projectName: teamRow.project_name || '',
    projectSummary: teamRow.project_summary || '',
    repoUrl: teamRow.repo_url || '',
    maxMembers: resolveTeamMemberCap(teamRow),
    tableNumber: teamRow.table_number || 'PENDING BAY',
    mentorAssigned: teamRow.mentor_assigned || 'Pending Assignment',
    members,
  };

  const latestPay = teamPayments[0];
  const paymentVerified = isTeamPaymentVerified(teamRow, latestPay);
  const paymentStatus: TeamTicketData['paymentStatus'] = resolveTeamPaymentStatus(
    teamRow,
    latestPay
  );

  // Gate pass issuance/visibility strictly behind Verified payment status
  if (!paymentVerified) {
    return {
      currentParticipantId: pCode,
      paymentStatus,
      team: teamInfo,
      passes: [],
    };
  }

  const ticketByUserId = new Map(existingTickets.map((t) => [t.user_id, t]));
  const passes: TeamTicketMember[] = [];

  const acceptedTeamMembers = allTeamMembers.filter(
    (m) => m.invite_status === 'accepted' || m.is_leader
  );

  for (let i = 0; i < acceptedTeamMembers.length; i += 1) {
    const m = acceptedTeamMembers[i];
    const memberUi = members[allTeamMembers.indexOf(m)];
    if (!m.user_id) continue;

    const linkedUser = memberUserMap.get(m.user_id);
    if (!linkedUser) continue;

    const memberCode = participantCodeOf(linkedUser);
    const memberFullName = fullNameOf(linkedUser);
    let ticket = ticketByUserId.get(linkedUser.user_id);

    if (!ticket) {
      ticket = await issueTicketForParticipant({
        userId: linkedUser.user_id,
        participantCode: memberCode,
        participantName: memberFullName,
        teamId: teamRow.team_id,
        paymentId: latestPay?.payment_id ?? null,
        seatZone: teamRow.table_number || 'PENDING BAY',
        registrationStatus: teamRow.registration_status,
      });
    }

    passes.push({
      member: memberUi,
      pass: {
        participantId: memberCode,
        ticketCode: ticket.unique_code,
        qrPayload: ensureTicketQrPayload(ticket, memberCode, memberFullName),
        passType: ticket.pass_type || 'FULL ACCESS // 24-HR HACKER PASS',
        registrationStatus:
          teamRow.registration_status || ticket.registration_status || 'Pending',
        gatePassPin: ticket.gate_pass_pin || '0000',
      },
    });
  }

  return {
    currentParticipantId: pCode,
    paymentStatus,
    team: teamInfo,
    passes,
  };
}

export async function buildVolunteerDashboardPayload(
  volunteerUserId: number
): Promise<VolunteerDashboardPayload | null> {
  const volunteer = await sbSelectSingle<DbUserRow>(
    'users',
    `user_id=eq.${volunteerUserId}&role=eq.volunteer&select=*`
  );
  if (!volunteer || !volunteer.active) return null;

  const [cfgData, timer, scheduleRows, annRows] = await Promise.all([
    getEventConfig(),
    getLiveEventTimer(),
    getCachedScheduleRows(),
    getCachedAnnouncementRows(),
  ]);

  return {
    authenticated: true,
    volunteer: sanitizeVolunteer(volunteer),
    eventConfig: cfgData.config,
    eventTimer: timer,
    schedule: scheduleRows.map((s) => ({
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
    })),
    announcements: annRows.map((a) => ({
      id: a.ann_code,
      title: a.title,
      message: a.message,
      author: a.author,
      priority: a.priority,
      timestamp:
        a.display_timestamp ||
        new Date(a.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      read: false,
      category: a.category,
    })),
  };
}

export async function buildAdminDashboardPayload(): Promise<AdminDashboardPayload> {
  const [
    cfgData,
    timer,
    adminUser,
    allUsers,
    allTeams,
    allTeamMembers,
    allPayments,
    paymentAuditRows,
    scheduleRows,
    requestRows,
    contactRows,
    annRows,
  ] = await Promise.all([
    getEventConfig(),
    getLiveEventTimer(),
    sbSelectSingle<DbUserRow>('users', 'role=eq.admin&select=*&order=user_id.asc&limit=1'),
    sbSelect<DbUserRow>('users', 'select=*&order=user_id.asc'),
    sbSelect<DbTeamRow>('teams', 'select=*&order=team_id.asc'),
    sbSelect<DbTeamMemberRow>('team_members', 'select=*&order=is_leader.desc,team_member_id.asc'),
    sbSelect<DbPaymentRow>('payments', 'select=*&order=payment_id.desc'),
    sbSelect<DbPaymentAuditRow>('payment_audit_logs', 'select=*&order=audit_id.desc'),
    getCachedScheduleRows(),
    sbSelect<DbParticipantRequestRow>('participant_requests', 'select=*&order=id.desc'),
    sbSelect<DbContactMessageRow>('contact_messages', 'select=*&order=id.desc'),
    getCachedAnnouncementRows(),
  ]);

  if (!adminUser) {
    throw new Error('Admin user missing in Supabase.');
  }

  const userById = new Map(allUsers.map((u) => [u.user_id, u]));
  const teamById = new Map(allTeams.map((t) => [t.team_id, t]));
  const membersByTeam = new Map<number, DbTeamMemberRow[]>();
  for (const m of allTeamMembers) {
    const arr = membersByTeam.get(m.team_id) ?? [];
    arr.push(m);
    membersByTeam.set(m.team_id, arr);
  }

  const teams: AdminTeamRecord[] = allTeams.map((t) => {
    const tMems = membersByTeam.get(t.team_id) ?? [];
    return {
      id: teamIdStringOf(t),
      teamCode: teamCodeOf(t),
      name: t.team_name,
      domain: t.domain_theme || '',
      projectName: t.project_name || '',
      projectSummary: t.project_summary || '',
      repoUrl: t.repo_url || '',
      registrationStatus: t.registration_status,
      paymentStatus: t.payment_status,
      registeredAt:
        new Date(t.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      tableNumber: t.table_number || 'PENDING',
      mentorAssigned: t.mentor_assigned || 'Pending Assignment',
      members: tMems.map((m) => {
        const u = m.user_id ? userById.get(m.user_id) : undefined;
        const name = u ? fullNameOf(u) : m.member_name || m.invited_email;
        return {
          id: u ? participantCodeOf(u) : m.member_code || `INV-${m.team_member_id}`,
          name,
          role: u?.display_role || m.member_role || 'Core Developer',
          email: u?.email || m.invited_email,
          phone: u?.contact_number || m.phone || '',
          avatarUrl: u ? resolveAvatarUrl(u, m.is_leader) : createAvatarSvg(name, m.is_leader ? '#B5122A' : '#D8D2C5'),
          isLeader: m.is_leader,
          status: m.invite_status === 'accepted' ? 'Confirmed' : 'Pending',
          college: u?.college_name || m.college || '',
          branch: u?.branch || m.branch || '',
        };
      }),
    };
  });

  const seenParticipantUserIds = new Set<number>();
  const participants: AdminParticipantRecord[] = allTeamMembers.map((m) => {
    const u = m.user_id ? userById.get(m.user_id) : undefined;
    if (u) seenParticipantUserIds.add(u.user_id);
    const t = teamById.get(m.team_id);
    const name = u ? fullNameOf(u).toUpperCase() : m.member_name || m.invited_email;
    return {
      id: u ? participantCodeOf(u) : m.member_code || `INV-${m.team_member_id}`,
      name,
      role: u?.display_role || m.member_role || 'PARTICIPANT',
      email: u?.email || m.invited_email,
      phone: u?.contact_number || m.phone || '',
      college: u?.college_name || m.college || '',
      branch: u?.branch || m.branch || '',
      year: u?.academic_year || '3rd Year (B.Tech)',
      avatarUrl: u ? resolveAvatarUrl(u, true) : createAvatarSvg(name, '#B5122A'),
      teamId: t ? teamIdStringOf(t) : `TEAM-${m.team_id}`,
      teamName: t?.team_name || 'TEAM',
      registrationStatus: t?.registration_status || 'Pending',
      paymentStatus: t?.payment_status || 'Pending',
      checkInStatus: (u?.check_in_status || 'Not Checked In') as AdminParticipantRecord['checkInStatus'],
      lastLoginAt: u?.last_login_at ?? null,
    };
  });

  // Also include unassigned registered participant accounts so admin can monitor & remove them
  for (const u of allUsers) {
    if (u.role !== 'participant' || seenParticipantUserIds.has(u.user_id)) continue;
    participants.push({
      id: participantCodeOf(u),
      name: fullNameOf(u).toUpperCase(),
      role: u.display_role || 'PARTICIPANT',
      email: u.email,
      phone: u.contact_number || '',
      college: u.college_name || '',
      branch: u.branch || '',
      year: u.academic_year || '3rd Year (B.Tech)',
      avatarUrl: resolveAvatarUrl(u, true),
      teamId: 'UNASSIGNED',
      teamName: 'SOLO / UNASSIGNED',
      registrationStatus: 'Pending',
      paymentStatus: 'Pending',
      checkInStatus: (u.check_in_status || 'Not Checked In') as AdminParticipantRecord['checkInStatus'],
      lastLoginAt: u.last_login_at ?? null,
    });
  }

  const payments: AdminPaymentRecord[] = allPayments.map((p) => {
    const u = p.participant_id ? userById.get(p.participant_id) : undefined;
    const t = teamById.get(p.team_id);
    return {
      id: p.payment_code || `PAY-${p.payment_id}`,
      participantId: u ? participantCodeOf(u) : 'N/A',
      participantName: u ? fullNameOf(u).toUpperCase() : p.payer_name,
      teamId: t ? teamIdStringOf(t) : `TEAM-${p.team_id}`,
      teamName: t?.team_name || 'TEAM',
      amount: Number(p.amount),
      currency: p.currency,
      date: new Date(p.payment_date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
      method: p.method,
      transactionRef: p.utr_number,
      status: mapDbPaymentStatusToUi(p.verification_status),
      note: p.note,
    };
  });

  const paymentAuditLog: PaymentAuditEntry[] = paymentAuditRows.map((a) => ({
    id: a.audit_code || `PAUD-${a.audit_id}`,
    paymentId: a.payment_code,
    previousStatus: a.previous_status,
    newStatus: a.new_status,
    adminUsername: a.admin_username,
    timestamp: a.created_at,
    evidenceNote: a.evidence_note,
  }));

  const volunteers = allUsers.filter((u) => u.role === 'volunteer').map(sanitizeVolunteer);

  const schedule: ScheduleItem[] = scheduleRows.map((s) => ({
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
  }));

  const requests: ParticipantRequest[] = requestRows.map((r) => ({
    id: r.request_code,
    participantId: r.participant_code,
    participantName: r.participant_name,
    teamId: r.team_id ? `TEAM-${r.team_id}` : 'TEAM',
    teamName: r.team_name,
    category: r.category,
    message: r.message,
    submittedAt: r.submitted_at_label || r.created_at,
    status: r.status,
    adminNote: r.admin_note ?? undefined,
  }));

  const contactMessages: ContactTicket[] = contactRows.map((c) => ({
    id: c.ticket_code,
    subject: c.subject,
    category: c.category,
    message: c.message,
    status: c.status,
    createdAt: c.created_at_label || c.created_at,
    reply: c.reply ?? undefined,
    senderName: c.sender_name ?? undefined,
    participantId: c.participant_code ?? undefined,
    teamName: c.team_name ?? undefined,
    read: c.is_read,
  }));

  const announcements: Announcement[] = annRows.map((a) => ({
    id: a.ann_code,
    title: a.title,
    message: a.message,
    author: a.author,
    priority: a.priority,
    timestamp:
      a.display_timestamp ||
      new Date(a.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST',
    read: false,
    category: a.category,
  }));

  const stats: AdminOverviewStats = {
    totalTeams: teams.length,
    totalParticipants: participants.length,
    totalVolunteers: volunteers.length,
    confirmedRegistrations: teams.filter((t) => t.registrationStatus === 'Confirmed').length,
    pendingRegistrations: teams.filter((t) => t.registrationStatus === 'Pending').length,
    verifiedPayments: payments.filter((p) => p.status === 'Verified').length,
    pendingPayments: payments.filter((p) => p.status === 'Pending').length,
    totalCollectedAmount: payments
      .filter((p) => p.status === 'Verified')
      .reduce((sum, p) => sum + p.amount, 0),
    currency: 'INR',
    unreadContactMessages: contactMessages.filter((m) => !m.read).length,
    openParticipantRequests: requests.filter(
      (r) => r.status === 'New' || r.status === 'Under Review'
    ).length,
  };

  return {
    authenticated: true,
    admin: sanitizeAdmin(adminUser),
    stats,
    eventConfig: cfgData.config,
    eventTimer: timer,
    teams,
    participants,
    payments,
    paymentAuditLog,
    schedule,
    requests,
    contactMessages,
    announcements,
    volunteers,
  };
}
