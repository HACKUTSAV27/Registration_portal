import type {
  AdminDashboardPayload,
  AdminProfile,
  Announcement,
  ContactTicket,
  DashboardPayload,
  EventConfig,
  FoodItem,
  GatewayAccountInfo,
  OrganizerContact,
  Participant,
  ParticipantRequest,
  PaymentInfo,
  PaymentStatusPayload,
  PortalLoginRole,
  ScheduleItem,
  SharedEventTimer,
  TeamInfo,
  UserRole,
  VolunteerDashboardPayload,
  VolunteerProfile,
} from '../types/dashboard';
import type { TeamTicketData } from '../types/tickets';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const err = (await res.json()) as { error?: string; code?: string };
      if (err.error) message = err.error;
      if (err.code) code = err.code;
    } catch {
      // ignore json parse failure
    }
    const error = new Error(message) as Error & { status?: number; code?: string };
    error.status = res.status;
    error.code = code;
    throw error;
  }

  return (await res.json()) as T;
}

export interface RegisterParticipantPayload {
  name: string;
  email: string;
  password: string;
  phone: string;
  college: string;
  branch: string;
  year: string;
  role: string;
  teamMode?: 'create' | 'join';
  teamName?: string;
  domain?: string;
  projectName?: string;
  teamCode?: string;
}

export interface SessionStatus {
  gateway: boolean;
  participant: boolean;
  volunteer: boolean;
  admin: boolean;
  adminMustChangePassword: boolean;
}

export interface GatewayConfigResponse {
  googleClientId: string;
  googleEnabled: boolean;
}

export interface GatewayAuthResponse {
  authenticated: boolean;
  role?: UserRole;
  redirectTo?: string;
  landingOnly?: boolean;
  account: GatewayAccountInfo | null;
}

export interface PublicHomePayload {
  eventConfig: EventConfig;
  eventTimer: SharedEventTimer;
  feePerTeam: number;
  organizers: OrganizerContact[];
  schedule: ScheduleItem[];
}

export const api = {
  // ---------------- PUBLIC LANDING / HOME ----------------
  getPublicHome: () => request<PublicHomePayload>('/api/event/home'),

  // ---------------- PORTAL ENTRY GATEWAY ----------------
  getGatewayConfig: () => request<GatewayConfigResponse>('/api/gateway/config'),

  getGatewaySession: () => request<GatewayAuthResponse>('/api/gateway/session'),

  gatewaySignup: (payload: {
    email: string;
    password: string;
    acceptedTerms: boolean;
    portalRole?: PortalLoginRole;
  }) =>
    request<GatewayAuthResponse>('/api/gateway/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  gatewayLogin: (payload: {
    email: string;
    password: string;
    acceptedTerms: boolean;
    portalRole?: PortalLoginRole;
  }) =>
    request<GatewayAuthResponse>('/api/gateway/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  gatewayGoogleAuth: (payload: {
    credential: string;
    acceptedTerms: boolean;
    portalRole?: PortalLoginRole;
  }) =>
    request<GatewayAuthResponse>('/api/gateway/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  gatewayLogout: () =>
    request<{ authenticated: boolean }>('/api/gateway/logout', {
      method: 'POST',
    }),

  // ---------------- SHARED SESSION & TIMER ----------------
  getSession: () => request<SessionStatus>('/api/session'),

  getTimer: () => request<SharedEventTimer>('/api/timer'),

  getDashboard: () => request<DashboardPayload>('/api/dashboard'),

  getTeamTickets: () => request<TeamTicketData>('/api/tickets/team'),

  updateParticipant: (payload: Partial<Participant>) =>
    request<{ participant: Participant; team: TeamInfo }>('/api/participant', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  uploadAvatar: async (blob: Blob): Promise<{ participant: Participant; team: TeamInfo }> => {
    const res = await fetch('/api/profile/avatar', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': blob.type || 'image/webp',
      },
      body: blob,
    });
    if (!res.ok) {
      let message = `Avatar upload failed (${res.status})`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // ignore parse failure
      }
      throw new Error(message);
    }
    return (await res.json()) as { participant: Participant; team: TeamInfo };
  },

  deleteAvatar: () =>
    request<{ participant: Participant; team: TeamInfo }>('/api/profile/avatar', {
      method: 'DELETE',
    }),

  createTeam: (payload: {
    name: string;
    domain?: string;
    projectName?: string;
    projectSummary?: string;
    repoUrl?: string;
  }) =>
    request<{ team: TeamInfo }>('/api/team/create', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinTeam: (payload: { teamCode: string }) =>
    request<{ pendingApproval?: boolean; team: TeamInfo }>('/api/team/join', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  cancelJoinRequest: () =>
    request<{ team: TeamInfo }>('/api/team/join-request', {
      method: 'DELETE',
    }),

  approveJoinRequest: (requestId: number) =>
    request<{ team: TeamInfo }>(`/api/team/requests/${requestId}/approve`, {
      method: 'POST',
    }),

  rejectJoinRequest: (requestId: number) =>
    request<{ team: TeamInfo }>(`/api/team/requests/${requestId}/reject`, {
      method: 'POST',
    }),

  removeTeamMember: (memberId: string) =>
    request<{ team: TeamInfo }>(`/api/team/members/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
    }),

  updateTeam: (
    payload: Partial<Pick<TeamInfo, 'name' | 'domain' | 'projectName' | 'projectSummary' | 'repoUrl'>>
  ) =>
    request<{ team: TeamInfo }>('/api/team', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getPaymentStatus: () => request<PaymentStatusPayload>('/api/payment/status'),

  downloadPaymentReceiptPdf: async (): Promise<{ blob: Blob; filename: string }> => {
    const res = await fetch('/api/payment/receipt/pdf', {
      method: 'GET',
      credentials: 'same-origin',
    });
    if (!res.ok) {
      let message = `Unable to download E-Receipt PDF (${res.status})`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // ignore
      }
      throw new Error(message);
    }
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match?.[1] || 'HACKUTSAV27-E-Receipt.pdf';
    const blob = await res.blob();
    return { blob, filename };
  },

  submitPayment: (payload: { transactionRef: string; method: string; note?: string; upiId?: string }) =>
    request<{ payment: PaymentInfo }>('/api/payment/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRazorpayConfig: () =>
    request<{ enabled: boolean; mode: 'test' | 'live' | 'disabled'; keyId: string | null }>(
      '/api/payment/razorpay/config'
    ),

  createRazorpayOrder: () =>
    request<{
      orderId: string;
      amount: number;
      amountRupees: number;
      currency: string;
      keyId: string;
      mode: 'test' | 'live';
      teamName: string;
      teamCode: string;
      memberCount: number;
      prefill: { name: string; email: string; contact: string };
    }>('/api/payment/razorpay/order', {
      method: 'POST',
    }),

  verifyRazorpayPayment: (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) =>
    request<{
      verified: boolean;
      alreadyVerified: boolean;
      status: PaymentStatusPayload | null;
      dashboard: DashboardPayload | null;
    }>('/api/payment/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleScheduleBookmark: (id: string) =>
    request<{ schedule: ScheduleItem[] }>(`/api/schedule/${id}/bookmark`, {
      method: 'PATCH',
    }),

  toggleFoodConfirm: (id: string) =>
    request<{ foodSchedule: FoodItem[] }>(`/api/food/${id}/confirm`, {
      method: 'PATCH',
    }),

  markAnnouncementRead: (id: string) =>
    request<{ announcements: Announcement[] }>(`/api/announcements/${id}/read`, {
      method: 'PATCH',
    }),

  markAllAnnouncementsRead: () =>
    request<{ announcements: Announcement[] }>('/api/announcements/read-all', {
      method: 'POST',
    }),

  submitContactTicket: (payload: { subject: string; category: string; message: string }) =>
    request<{ contactTickets: ContactTicket[]; created: ContactTicket }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitParticipantRequest: (payload: { category: string; message: string }) =>
    request<{ participantRequests: ParticipantRequest[]; created: ParticipantRequest }>('/api/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    request<{ authenticated: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ authenticated: boolean; dashboard: DashboardPayload }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  registerParticipant: (payload: RegisterParticipantPayload) =>
    request<{ authenticated: boolean; dashboard: DashboardPayload }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // ---------------- VOLUNTEER (HACKCREW) ----------------
  volunteerLogin: (payload: { email: string; password: string }) =>
    request<{ authenticated: boolean; dashboard: VolunteerDashboardPayload }>('/api/volunteer/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  volunteerLogout: () =>
    request<{ authenticated: boolean }>('/api/volunteer/logout', {
      method: 'POST',
    }),

  getVolunteerDashboard: () => request<VolunteerDashboardPayload>('/api/volunteer/dashboard'),

  updateVolunteerProfile: (payload: { name?: string; email?: string; phone?: string; bio?: string }) =>
    request<{ volunteer: VolunteerProfile }>('/api/volunteer/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  uploadVolunteerAvatar: async (blob: Blob): Promise<{ volunteer: VolunteerProfile }> => {
    const res = await fetch('/api/volunteer/avatar', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': blob.type || 'image/webp' },
      body: blob,
    });
    if (!res.ok) {
      let message = `Avatar upload failed (${res.status})`;
      try {
        const err = (await res.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // ignore
      }
      throw new Error(message);
    }
    return (await res.json()) as { volunteer: VolunteerProfile };
  },

  deleteVolunteerAvatar: () =>
    request<{ volunteer: VolunteerProfile }>('/api/volunteer/avatar', {
      method: 'DELETE',
    }),

  // ---------------- ADMIN ----------------
  adminLogin: (payload: { username: string; password: string }) =>
    request<{ authenticated: boolean; mustChangePassword: boolean; admin: AdminProfile }>(
      '/api/admin/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  adminLogout: () =>
    request<{ authenticated: boolean }>('/api/admin/logout', {
      method: 'POST',
    }),

  getAdminMe: () =>
    request<{ authenticated: boolean; mustChangePassword: boolean; admin: AdminProfile }>(
      '/api/admin/me'
    ),

  changeAdminPassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean; mustChangePassword: boolean; admin: AdminProfile }>(
      '/api/admin/change-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  getAdminDashboard: () => request<AdminDashboardPayload>('/api/admin/dashboard'),

  updateAdminProfile: (payload: { name?: string; email?: string; phone?: string }) =>
    request<{ admin: AdminProfile }>('/api/admin/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  timerStart: () => request<{ eventTimer: SharedEventTimer }>('/api/admin/timer/start', { method: 'POST' }),
  timerStop: () => request<{ eventTimer: SharedEventTimer }>('/api/admin/timer/stop', { method: 'POST' }),
  timerResume: () => request<{ eventTimer: SharedEventTimer }>('/api/admin/timer/resume', { method: 'POST' }),
  timerReset: () => request<{ eventTimer: SharedEventTimer }>('/api/admin/timer/reset', { method: 'POST' }),
  timerSetDuration: (payload: { hours?: number; minutes?: number; durationSeconds?: number }) =>
    request<{ eventTimer: SharedEventTimer }>('/api/admin/timer/duration', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdminTeam: (
    id: string,
    payload: { registrationStatus?: 'Confirmed' | 'Pending'; tableNumber?: string; mentorAssigned?: string }
  ) =>
    request<AdminDashboardPayload>(`/api/admin/teams/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateAdminParticipant: (
    id: string,
    payload: { status?: 'Confirmed' | 'Pending'; checkInStatus?: 'Not Checked In' | 'Pre-Verified' | 'Checked In' }
  ) =>
    request<AdminDashboardPayload>(`/api/admin/participants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAdminParticipant: (id: string) =>
    request<AdminDashboardPayload>(`/api/admin/participants/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  updateAdminPayment: (id: string, payload: { status: string; evidenceNote: string }) =>
    request<AdminDashboardPayload>(`/api/admin/payments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createScheduleItem: (payload: Omit<ScheduleItem, 'id' | 'bookmarked'>) =>
    request<{ schedule: ScheduleItem[] }>('/api/admin/schedule', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateScheduleItem: (id: string, payload: Partial<ScheduleItem>) =>
    request<{ schedule: ScheduleItem[] }>(`/api/admin/schedule/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteScheduleItem: (id: string) =>
    request<{ schedule: ScheduleItem[] }>(`/api/admin/schedule/${id}`, {
      method: 'DELETE',
    }),

  updateParticipantRequest: (
    id: string,
    payload: { status?: ParticipantRequest['status']; adminNote?: string }
  ) =>
    request<{ requests: ParticipantRequest[] }>(`/api/admin/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateContactMessage: (
    id: string,
    payload: { read?: boolean; status?: ContactTicket['status']; reply?: string }
  ) =>
    request<{ contactMessages: ContactTicket[] }>(`/api/admin/contacts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createAnnouncement: (payload: { title: string; message: string; priority: string; category: string }) =>
    request<{ announcements: Announcement[] }>('/api/admin/announcements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAnnouncement: (id: string, payload: Partial<Announcement>) =>
    request<{ announcements: Announcement[] }>(`/api/admin/announcements/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteAnnouncement: (id: string) =>
    request<{ announcements: Announcement[] }>(`/api/admin/announcements/${id}`, {
      method: 'DELETE',
    }),

  createVolunteer: (payload: {
    username: string;
    password: string;
    name: string;
    role: string;
    email?: string;
    phone?: string;
    responsibilities?: string;
    shift?: string;
    zone?: string;
  }) =>
    request<{ volunteers: VolunteerProfile[] }>('/api/admin/volunteers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateVolunteer: (
    id: string,
    payload: Partial<Pick<VolunteerProfile, 'name' | 'role' | 'email' | 'phone' | 'responsibilities' | 'shift' | 'zone' | 'active'>> & {
      action?: 'promote' | 'demote';
    }
  ) =>
    request<{ volunteers: VolunteerProfile[] }>(`/api/admin/volunteers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateAdminEventConfig: (payload: {
    eventName?: string;
    tagline?: string;
    timezone?: string;
    registrationOpenISO?: string;
    registrationCloseISO?: string;
    hackathonStartISO?: string;
    prizeHighlight?: string;
    venue?: string;
    feePerTeam?: number;
    upiId?: string;
    organizers?: OrganizerContact[];
  }) =>
    request<AdminDashboardPayload>('/api/admin/event-config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteVolunteer: (id: string) =>
    request<{ volunteers: VolunteerProfile[] }>(`/api/admin/volunteers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
