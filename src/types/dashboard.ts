export type RegistrationStatus = 'Confirmed' | 'Pending';
export type PaymentStatus = 'Verified' | 'Pending' | 'Rejected';

export type UserRole = 'participant' | 'volunteer' | 'admin' | 'gateway';
export type PortalLoginRole = 'participant' | 'volunteer';

export interface GatewayAccountInfo {
  id: string;
  email: string;
  name?: string;
  provider?: 'local' | 'google';
  role?: UserRole;
  landingOnly?: boolean;
}

export type NavSection =
  | 'dashboard'
  | 'team'
  | 'profile'
  | 'ticket'
  | 'payment'
  | 'schedule'
  | 'announcements'
  | 'contact'
  | 'about';

export type VolunteerNavSection = 'dashboard' | 'profile' | 'schedule';

export type AdminNavSection =
  | 'dashboard'
  | 'settings'
  | 'timer'
  | 'teams'
  | 'participants'
  | 'payments'
  | 'schedule'
  | 'requests'
  | 'contacts'
  | 'announcements'
  | 'volunteers'
  | 'profile';

export interface Participant {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  college: string;
  branch: string;
  year: string;
  github: string;
  linkedin: string;
  portfolio: string;
  skills: string[];
  avatarUrl: string;
  hasCustomAvatar?: boolean;
  bio: string;
  checkInStatus: 'Not Checked In' | 'Pre-Verified' | 'Checked In';
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  email: string;
  avatarUrl: string;
  hasCustomAvatar?: boolean;
  isLeader: boolean;
  status: 'Confirmed' | 'Pending';
  skills: string[];
  college?: string;
  branch?: string;
  github?: string;
  bio?: string;
}

export interface PendingJoinRequest {
  requestId: number;
  participantId: string;
  name: string;
  email: string;
  college: string;
  branch: string;
  avatarUrl: string;
  requestedAt: string;
}

export interface MyPendingTeamJoin {
  teamId: string;
  teamCode: string;
  teamName: string;
  domain: string;
  requestedAt: string;
}

export interface TeamInfo {
  id: string;
  teamCode: string;
  name: string;
  domain: string;
  projectName: string;
  projectSummary: string;
  repoUrl: string;
  maxMembers: number;
  tableNumber: string;
  mentorAssigned: string;
  members: TeamMember[];
  pendingJoinRequests?: PendingJoinRequest[];
  myPendingJoin?: MyPendingTeamJoin | null;
}

export interface TicketInfo {
  participantId: string;
  ticketCode: string;
  passType: string;
  seatZone: string;
  qrPayload: string;
  registrationStatus: RegistrationStatus;
  issuedAt: string;
  gatePassPin: string;
}

export interface PaymentRecord {
  id: string;
  receiptNumber?: string;
  teamId?: string;
  teamName?: string;
  memberCount?: number;
  upiId?: string;
  utrNumber?: string;
  paymentDate?: string;
  paymentTime?: string;
  paidAtISO?: string;
  date: string;
  amount: number;
  currency: string;
  method: string;
  transactionRef: string;
  status: PaymentStatus;
  note: string;
  verifiedBy?: string;
}

export type RegistrationPaymentCondition =
  | 'REGISTRATION_PENDING'
  | 'PAYMENT_PENDING'
  | 'REGISTRATION_COMPLETED_PAYMENT_SUCCESSFUL';

export interface PaymentStatusPayload {
  condition: RegistrationPaymentCondition;
  statusLabel:
    | 'Registration Pending'
    | 'Payment Pending'
    | 'Registration Completed – Payment Successful';
  canDownloadReceipt: boolean;
  teamId: string;
  teamName: string;
  memberCount: number;
  payment: PaymentInfo;
  verifiedRecord: PaymentRecord | null;
}

export interface PaymentInfo {
  status: PaymentStatus;
  registrationStatus: RegistrationStatus;
  feePerTeam: number;
  currency: string;
  lastUpdated: string;
  transactionRef: string;
  upiId: string;
  verifiedBy: string;
  history: PaymentRecord[];
}

export interface ScheduleItem {
  id: string;
  day: string;
  dateLabel: string;
  time: string;
  endTime?: string;
  title: string;
  description: string;
  venue: string;
  category: 'Check-In' | 'Ceremony' | 'Coding' | 'Mentoring' | 'Judging' | 'Break';
  progress: 'completed' | 'upcoming' | 'next';
  bookmarked: boolean;
}

export interface FoodItem {
  id: string;
  day: string;
  mealType: 'Breakfast' | 'Lunch' | 'High Tea' | 'Dinner' | 'Midnight Fuel';
  time: string;
  venue: string;
  menu: string[];
  redeemed: boolean;
  preferenceConfirmed: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  author: string;
  priority: 'critical' | 'normal' | 'update';
  timestamp: string;
  read: boolean;
  category: string;
}

export interface ContactTicket {
  id: string;
  subject: string;
  category: 'Technical' | 'Registration' | 'Payment' | 'Accommodation' | 'General';
  message: string;
  status: 'Open' | 'Responded' | 'Resolved';
  createdAt: string;
  reply?: string;
  senderName?: string;
  participantId?: string;
  teamName?: string;
  read?: boolean;
}

export interface ParticipantRequest {
  id: string;
  participantId: string;
  participantName: string;
  teamId: string;
  teamName: string;
  category: 'Registration Issue' | 'Team Change' | 'Profile Correction' | 'Payment Query' | 'General Request';
  message: string;
  submittedAt: string;
  status: 'New' | 'Under Review' | 'Resolved' | 'Rejected';
  adminNote?: string;
}

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface TimerAuditEntry {
  id: string;
  action: 'Started' | 'Stopped' | 'Resumed' | 'Reset' | 'Duration Changed';
  adminUsername: string;
  timestamp: string;
  detail: string;
}

export interface SharedEventTimer {
  durationSeconds: number;
  remainingSeconds: number;
  remainingSecondsAtUpdate: number;
  status: TimerStatus;
  startedAt: string | null;
  lastUpdatedAt: string;
  updatedBy: string;
  serverTimeMs: number;
  auditLog: TimerAuditEntry[];
}

export interface VolunteerProfile {
  id: string;
  username: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  responsibilities: string[];
  shift: string;
  zone: string;
  bio: string;
  avatarUrl: string;
  hasCustomAvatar?: boolean;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface AdminTeamRecord {
  id: string;
  teamCode: string;
  name: string;
  domain: string;
  projectName: string;
  projectSummary: string;
  repoUrl: string;
  registrationStatus: RegistrationStatus;
  paymentStatus: 'Verified' | 'Pending' | 'Failed' | 'Rejected' | 'Refunded';
  registeredAt: string;
  tableNumber: string;
  mentorAssigned: string;
  members: Array<{
    id: string;
    name: string;
    role: string;
    email: string;
    phone: string;
    avatarUrl: string;
    isLeader: boolean;
    status: 'Confirmed' | 'Pending';
    college: string;
    branch: string;
  }>;
}

export interface AdminParticipantRecord {
  id: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  college: string;
  branch: string;
  year: string;
  avatarUrl: string;
  teamId: string;
  teamName: string;
  registrationStatus: RegistrationStatus;
  paymentStatus: 'Verified' | 'Pending' | 'Failed' | 'Rejected' | 'Refunded';
  checkInStatus: 'Not Checked In' | 'Pre-Verified' | 'Checked In';
  lastLoginAt?: string | null;
}

export interface AdminPaymentRecord {
  id: string;
  receiptNumber?: string;
  participantId: string;
  participantName: string;
  teamId: string;
  teamName: string;
  memberCount?: number;
  upiId?: string;
  utrNumber?: string;
  paymentDate?: string;
  paymentTime?: string;
  paidAtISO?: string;
  amount: number;
  currency: string;
  date: string;
  method: string;
  transactionRef: string;
  status: 'Verified' | 'Pending' | 'Failed' | 'Rejected' | 'Refunded';
  note: string;
  verifiedBy?: string;
}

export interface PaymentAuditEntry {
  id: string;
  paymentId: string;
  previousStatus: string;
  newStatus: string;
  adminUsername: string;
  timestamp: string;
  evidenceNote: string;
}

export interface AdminProfile {
  username: string;
  name: string;
  role: string;
  email: string;
  phone: string;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
}

export interface AdminOverviewStats {
  totalTeams: number;
  totalParticipants: number;
  totalVolunteers: number;
  confirmedRegistrations: number;
  pendingRegistrations: number;
  verifiedPayments: number;
  pendingPayments: number;
  totalCollectedAmount: number;
  currency: string;
  unreadContactMessages: number;
  openParticipantRequests: number;
}

export interface VolunteerDashboardPayload {
  authenticated: boolean;
  volunteer: VolunteerProfile;
  eventConfig: EventConfig;
  feePerTeam?: number;
  upiId?: string;
  organizers?: OrganizerContact[];
  eventTimer: SharedEventTimer;
  schedule: ScheduleItem[];
  announcements: Announcement[];
}

export interface AdminDashboardPayload {
  authenticated: boolean;
  admin: AdminProfile;
  stats: AdminOverviewStats;
  eventConfig: EventConfig;
  feePerTeam?: number;
  upiId?: string;
  organizers?: OrganizerContact[];
  eventTimer: SharedEventTimer;
  teams: AdminTeamRecord[];
  participants: AdminParticipantRecord[];
  payments: AdminPaymentRecord[];
  paymentAuditLog: PaymentAuditEntry[];
  schedule: ScheduleItem[];
  requests: ParticipantRequest[];
  contactMessages: ContactTicket[];
  announcements: Announcement[];
  volunteers: VolunteerProfile[];
}

export interface OrganizerContact {
  name: string;
  role: string;
  phone: string;
  email: string;
  availability: string;
}

export interface EventConfig {
  eventName: string;
  tagline: string;
  timezone: string;
  registrationOpenISO: string;
  registrationCloseISO: string;
  hackathonStartISO: string;
  prizeHighlight: string;
  venue: string;
}

export interface DashboardPayload {
  authenticated: boolean;
  eventConfig: EventConfig;
  eventTimer?: SharedEventTimer;
  participant: Participant;
  team: TeamInfo;
  ticket: TicketInfo | null;
  payment: PaymentInfo;
  schedule: ScheduleItem[];
  foodSchedule: FoodItem[];
  announcements: Announcement[];
  contactTickets: ContactTicket[];
  participantRequests?: ParticipantRequest[];
  organizers: OrganizerContact[];
}
