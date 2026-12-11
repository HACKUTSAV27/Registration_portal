import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminDashboardPayload,
  AdminOverviewStats,
  AdminParticipantRecord,
  AdminPaymentRecord,
  AdminProfile,
  AdminTeamRecord,
  DashboardPayload,
  Participant,
  ParticipantRequest,
  PaymentAuditEntry,
  PaymentInfo,
  PaymentRecord,
  PaymentStatus,
  PaymentStatusPayload,
  RegistrationPaymentCondition,
  SharedEventTimer,
  TeamInfo,
  TicketInfo,
  VolunteerDashboardPayload,
  VolunteerProfile,
} from '../../src/types/dashboard.js';
import { hashPasswordArgon2id } from '../security/auth.js';

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
export const AVATARS_DIR = path.resolve(process.cwd(), 'server', 'uploads', 'avatars');

export interface AvatarMeta {
  filename: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  updatedAt: string;
}

export interface StoredAdminAccount extends AdminProfile {
  passwordHash: string;
}

export interface StoredVolunteerAccount extends VolunteerProfile {
  passwordHash: string;
}

export interface StoredSession {
  tokenHash: string;
  role: 'admin' | 'volunteer' | 'participant';
  subjectId: string;
  expiresAt: number;
}

export interface StoredParticipantAccount {
  id: string;
  email: string;
  passwordHash: string;
  teamId: string;
  participant: Participant;
  ticket: TicketInfo;
  payment: PaymentInfo;
}

export interface StoreSchema extends DashboardPayload {
  avatars: Record<string, AvatarMeta>;
  adminAccount: StoredAdminAccount;
  volunteers: StoredVolunteerAccount[];
  participantAccounts: StoredParticipantAccount[];
  sessions: StoredSession[];
  eventTimer: SharedEventTimer;
  teamsRegistry: AdminTeamRecord[];
  participantsRegistry: AdminParticipantRecord[];
  paymentsRegistry: AdminPaymentRecord[];
  paymentAuditLog: PaymentAuditEntry[];
  participantRequests: ParticipantRequest[];
}

const DEFAULT_BOOTSTRAP_ADMIN_PASS = process.env.HACKUTSAV_ADMIN_BOOTSTRAP_PASS || 'hackutsav2027';
const DEFAULT_BOOTSTRAP_CREW_PASS = process.env.HACKUTSAV_CREW_BOOTSTRAP_PASS || 'hackcrew2027';
const DEFAULT_BOOTSTRAP_PARTICIPANT_PASS =
  process.env.HACKUTSAV_PARTICIPANT_BOOTSTRAP_PASS || 'hackutsav27';

export function computeLiveTimerSnapshot(timer: SharedEventTimer, nowMs = Date.now()): SharedEventTimer {
  if (timer.status !== 'running') {
    return {
      ...timer,
      remainingSeconds: Math.max(0, Math.floor(timer.remainingSecondsAtUpdate)),
      serverTimeMs: nowMs,
    };
  }
  const elapsedSec = Math.max(0, (nowMs - Date.parse(timer.lastUpdatedAt)) / 1000);
  const remaining = Math.max(0, Math.floor(timer.remainingSecondsAtUpdate - elapsedSec));
  return {
    ...timer,
    remainingSeconds: remaining,
    status: remaining === 0 ? 'completed' : 'running',
    serverTimeMs: nowMs,
  };
}

export function formatIstPaymentParts(dateObj: Date = new Date()): {
  paymentDate: string;
  paymentTime: string;
  paidAtISO: string;
  dateLabel: string;
} {
  const paymentDate = dateObj.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const paymentTime = `${dateObj.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  })} IST`;
  const isoParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);
  const time24 = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dateObj);
  return {
    paymentDate,
    paymentTime,
    paidAtISO: dateObj.toISOString(),
    dateLabel: `${isoParts} ${time24} IST`,
  };
}

export function deriveReceiptNumber(paymentId: string, existing?: string): string {
  if (existing && existing.trim()) return existing.trim();
  const suffix = paymentId.replace(/[^A-Z0-9]/gi, '').replace(/^PAY/i, '') || '000';
  return `RCPT-HU27-${suffix}`;
}

function parseLegacyPaymentDateTime(
  rawDate: string,
  paidAtISO?: string
): { paymentDate: string; paymentTime: string } {
  if (paidAtISO) {
    const d = new Date(paidAtISO);
    if (!Number.isNaN(d.getTime())) {
      const parts = formatIstPaymentParts(d);
      return { paymentDate: parts.paymentDate, paymentTime: parts.paymentTime };
    }
  }
  const isoMatch = rawDate.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/);
  if (isoMatch) {
    const parsed = new Date(`${isoMatch[1]}T${isoMatch[2]}:00+05:30`);
    if (!Number.isNaN(parsed.getTime())) {
      const parts = formatIstPaymentParts(parsed);
      return { paymentDate: parts.paymentDate, paymentTime: parts.paymentTime };
    }
  }
  const commaParts = rawDate.split(',').map((s) => s.trim());
  if (commaParts.length >= 2) {
    return {
      paymentDate: commaParts[0],
      paymentTime: commaParts.slice(1).join(' '),
    };
  }
  return {
    paymentDate: rawDate || '—',
    paymentTime: '—',
  };
}

export function resolveRegistrationPaymentState(
  registrationStatus: string,
  paymentStatus: string
): {
  condition: RegistrationPaymentCondition;
  statusLabel:
    | 'Registration Pending'
    | 'Payment Pending'
    | 'Registration Completed – Payment Successful';
  canDownloadReceipt: boolean;
} {
  if (registrationStatus !== 'Confirmed') {
    return {
      condition: 'REGISTRATION_PENDING',
      statusLabel: 'Registration Pending',
      canDownloadReceipt: false,
    };
  }
  if (paymentStatus !== 'Verified') {
    return {
      condition: 'PAYMENT_PENDING',
      statusLabel: 'Payment Pending',
      canDownloadReceipt: false,
    };
  }
  return {
    condition: 'REGISTRATION_COMPLETED_PAYMENT_SUCCESSFUL',
    statusLabel: 'Registration Completed – Payment Successful',
    canDownloadReceipt: true,
  };
}

export function createAvatarSvg(nameOrInitials: string, accent = '#B5122A'): string {
  const parts = String(nameOrInitials || 'HU')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'HU').toUpperCase();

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
    <text x="80" y="92" text-anchor="middle" font-family="Orbitron, sans-serif" font-size="42" font-weight="700" fill="#D8D2C5" letter-spacing="2">${initials || 'HU'}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const DEFAULT_DB: StoreSchema = {
  authenticated: true,
  avatars: {},
  adminAccount: {
    username: process.env.HACKUTSAV_ADMIN_USER || 'hackutsavadmin',
    passwordHash: hashPasswordArgon2id(DEFAULT_BOOTSTRAP_ADMIN_PASS),
    name: 'HACKUTSAV COMMAND ADMIN',
    role: 'CHIEF EVENT ADMINISTRATOR',
    email: 'admin@hackutsav27.in',
    phone: '+91 98100 00027',
    mustChangePassword: true,
    lastLoginAt: null,
  },
  participantAccounts: [],
  sessions: [],
  eventTimer: {
    durationSeconds: 45 * 3600,
    remainingSeconds: 45 * 3600,
    remainingSecondsAtUpdate: 45 * 3600,
    status: 'idle',
    startedAt: null,
    lastUpdatedAt: new Date().toISOString(),
    updatedBy: 'SYSTEM BOOTSTRAP',
    serverTimeMs: Date.now(),
    auditLog: [
      {
        id: 'TMR-001',
        action: 'Duration Changed',
        adminUsername: 'SYSTEM',
        timestamp: new Date().toISOString(),
        detail: 'Initialized default shared hackathon timer to 45 HOURS.',
      },
    ],
  },
  volunteers: [
    {
      id: 'HC27-V-101',
      username: 'vikram.crew',
      passwordHash: hashPasswordArgon2id(DEFAULT_BOOTSTRAP_CREW_PASS),
      name: 'VIKRAMADITYA SEN',
      role: 'SECTOR B FLOOR LEAD',
      email: 'vikram.sen@hackcrew.in',
      phone: '+91 98450 11223',
      responsibilities: [
        'Manage Sector B bay check-ins & hardware kit distribution',
        'Coordinate mentor checkpoint rotations at Bay 10–18',
        'Verify meal pass scanning during Refuel Deck shifts',
      ],
      shift: 'SHIFT A (07:30 AM – 07:30 PM IST)',
      zone: 'SECTOR B // INNOVATION ARENA',
      bio: 'Senior technical volunteer overseeing power telemetry and bay operations.',
      avatarUrl: createAvatarSvg('Vikramaditya Sen', '#B5122A'),
      hasCustomAvatar: false,
      active: true,
      createdAt: '2027-01-05T10:00:00+05:30',
    },
    {
      id: 'HC27-V-102',
      username: 'neha.crew',
      passwordHash: hashPasswordArgon2id(DEFAULT_BOOTSTRAP_CREW_PASS),
      name: 'NEHA KAPUR',
      role: 'REGISTRATION & QR GATE OFFICER',
      email: 'neha.kapur@hackcrew.in',
      phone: '+91 98450 44556',
      responsibilities: [
        'Operate Atrium QR Pass Gate Desk',
        'Assist teams with badge verification and kit replacement',
      ],
      shift: 'SHIFT A (07:30 AM – 07:30 PM IST)',
      zone: 'ATRIUM COMMAND DESK',
      bio: 'Gate operations coordinator ensuring smooth participant onboarding.',
      avatarUrl: createAvatarSvg('Neha Kapur', '#D8D2C5'),
      hasCustomAvatar: false,
      active: true,
      createdAt: '2027-01-06T12:15:00+05:30',
    },
  ],
  teamsRegistry: [
    {
      id: 'TEAM-784',
      teamCode: 'HU27-VORTEX',
      name: 'CRIMSON VORTEX',
      domain: 'AI & AUTONOMOUS INFRASTRUCTURE',
      projectName: 'AEGIS GRID OS',
      projectSummary:
        'Autonomous micro-grid fault prediction and real-time emergency power routing mesh powered by edge telemetry nodes.',
      repoUrl: 'https://github.com/crimson-vortex/aegis-grid-os',
      registrationStatus: 'Confirmed',
      paymentStatus: 'Verified',
      registeredAt: '2027-01-12 14:20 IST',
      tableNumber: 'BAY-14 // SECTOR B',
      mentorAssigned: 'Dr. Vikramaditya Rao (Grid Systems)',
      members: [],
    },
    {
      id: 'TEAM-812',
      teamCode: 'HU27-OBSIDIAN',
      name: 'OBSIDIAN PULSE',
      domain: 'CYBERSECURITY & ZERO-TRUST',
      projectName: 'SENTINEL MESH',
      projectSummary: 'Zero-trust lateral threat containment engine for campus IoT networks.',
      repoUrl: 'https://github.com/obsidian-pulse/sentinel-mesh',
      registrationStatus: 'Confirmed',
      paymentStatus: 'Verified',
      registeredAt: '2027-01-14 09:42 IST',
      tableNumber: 'BAY-07 // SECTOR A',
      mentorAssigned: 'Prof. R. Subramanian',
      members: [
        {
          id: 'HU27-P-0510',
          name: 'Kabir Mehta',
          role: 'Team Lead / Security',
          email: 'kabir.m@tech.edu.in',
          phone: '+91 97111 22330',
          avatarUrl: createAvatarSvg('Kabir Mehta', '#B5122A'),
          isLeader: true,
          status: 'Confirmed',
          college: 'Apex Institute of Technology',
          branch: 'Cyber Security',
        },
        {
          id: 'HU27-P-0511',
          name: 'Ishita Bose',
          role: 'Systems Engineer',
          email: 'ishita.b@tech.edu.in',
          phone: '+91 97111 22331',
          avatarUrl: createAvatarSvg('Ishita Bose', '#D8D2C5'),
          isLeader: false,
          status: 'Confirmed',
          college: 'Apex Institute of Technology',
          branch: 'Computer Science',
        },
      ],
    },
    {
      id: 'TEAM-849',
      teamCode: 'HU27-QUANTUM',
      name: 'CRIMSON QUANTA',
      domain: 'FINTECH & FRAUD TELEMETRY',
      projectName: 'COERCIONSAFE LEDGER',
      projectSummary: 'Real-time duress-aware UPI transaction anomaly shield.',
      repoUrl: 'https://github.com/crimson-quanta/coercionsafe',
      registrationStatus: 'Pending',
      paymentStatus: 'Pending',
      registeredAt: '2027-01-18 18:10 IST',
      tableNumber: 'BAY-21 // SECTOR C',
      mentorAssigned: 'Pending Assignment',
      members: [
        {
          id: 'HU27-P-0602',
          name: 'Karthikeya A.',
          role: 'Team Lead / FinTech AI',
          email: 'karthikeya@frontier.edu.in',
          phone: '+91 97222 88990',
          avatarUrl: createAvatarSvg('Karthikeya A', '#B5122A'),
          isLeader: true,
          status: 'Pending',
          college: 'Frontier Engineering College',
          branch: 'Artificial Intelligence',
        },
        {
          id: 'HU27-P-0603',
          name: 'Devansh Joshi',
          role: 'Full-Stack Developer',
          email: 'devansh.j@frontier.edu.in',
          phone: '+91 97222 88991',
          avatarUrl: createAvatarSvg('Devansh Joshi', '#D8D2C5'),
          isLeader: false,
          status: 'Confirmed',
          college: 'Frontier Engineering College',
          branch: 'Computer Science',
        },
      ],
    },
  ],
  participantsRegistry: [],
  paymentsRegistry: [
    {
      id: 'PAY-101',
      receiptNumber: 'RCPT-HU27-101',
      participantId: 'HU27-P-0419',
      participantName: 'AARAV SHARMA',
      teamId: 'TEAM-784',
      teamName: 'CRIMSON VORTEX',
      memberCount: 4,
      upiId: 'hackutsav27@okaxis',
      utrNumber: 'UTR-409827165432',
      paymentDate: '12 Jan 2027',
      paymentTime: '02:15 PM IST',
      paidAtISO: '2027-01-12T14:15:00+05:30',
      amount: 800,
      currency: 'INR',
      date: '2027-01-12 14:15 IST',
      method: 'UPI Instant Transfer',
      transactionRef: 'UTR-409827165432',
      status: 'Verified',
      note: 'Team registration fee (4 members) verified & locked.',
      verifiedBy: 'Finance Desk // Automated Recon #12',
    },
    {
      id: 'PAY-102',
      receiptNumber: 'RCPT-HU27-102',
      participantId: 'HU27-P-0510',
      participantName: 'Kabir Mehta',
      teamId: 'TEAM-812',
      teamName: 'OBSIDIAN PULSE',
      memberCount: 2,
      upiId: 'hackutsav27@okaxis',
      utrNumber: 'UTR-519082341122',
      paymentDate: '14 Jan 2027',
      paymentTime: '09:40 AM IST',
      paidAtISO: '2027-01-14T09:40:00+05:30',
      amount: 800,
      currency: 'INR',
      date: '2027-01-14 09:40 IST',
      method: 'UPI Instant Transfer',
      transactionRef: 'UTR-519082341122',
      status: 'Verified',
      note: 'Verified against Axis settlement batch #14.',
      verifiedBy: 'Finance Desk // Batch #14',
    },
    {
      id: 'PAY-103',
      receiptNumber: 'RCPT-HU27-103',
      participantId: 'HU27-P-0602',
      participantName: 'Karthikeya A.',
      teamId: 'TEAM-849',
      teamName: 'CRIMSON QUANTA',
      memberCount: 2,
      upiId: 'hackutsav27@okaxis',
      utrNumber: 'UTR-662019283746',
      paymentDate: '18 Jan 2027',
      paymentTime: '06:05 PM IST',
      paidAtISO: '2027-01-18T18:05:00+05:30',
      amount: 800,
      currency: 'INR',
      date: '2027-01-18 18:05 IST',
      method: 'UPI Instant Transfer',
      transactionRef: 'UTR-662019283746',
      status: 'Pending',
      note: 'Awaiting bank UTR reconciliation check.',
      verifiedBy: 'Pending Verification',
    },
  ],
  paymentAuditLog: [
    {
      id: 'PAUD-01',
      paymentId: 'PAY-101',
      previousStatus: 'Pending',
      newStatus: 'Verified',
      adminUsername: 'Finance Recon #12',
      timestamp: '2027-01-12T14:20:00+05:30',
      evidenceNote: 'Confirmed UTR-409827165432 in settlement sheet.',
    },
  ],
  participantRequests: [
    {
      id: 'REQ-201',
      participantId: 'HU27-P-0419',
      participantName: 'AARAV SHARMA',
      teamId: 'TEAM-784',
      teamName: 'CRIMSON VORTEX',
      category: 'General Request',
      message: 'Requesting bench 12V DC adapter allocation for our micro-grid sensor prototype at Bay-14.',
      submittedAt: '2027-01-16 15:10 IST',
      status: 'Under Review',
      adminNote: 'Assigned to Infrastructure Ops for hardware check.',
    },
    {
      id: 'REQ-202',
      participantId: 'HU27-P-0602',
      participantName: 'Karthikeya A.',
      teamId: 'TEAM-849',
      teamName: 'CRIMSON QUANTA',
      category: 'Payment Query',
      message: 'Uploaded UTR-662019283746 from SBI YONO; kindly confirm settlement verification.',
      submittedAt: '2027-01-19 10:05 IST',
      status: 'New',
    },
  ],
  eventConfig: {
    eventName: "HACKUTSAV '27",
    tagline: 'NEXT ERA HACKATHON',
    timezone: 'Asia/Kolkata',
    registrationOpenISO: '2027-01-01T00:00:00+05:30',
    registrationCloseISO: '2027-02-14T23:59:59+05:30',
    hackathonStartISO: '2027-02-19T09:00:00+05:30',
    prizeHighlight: '24 HRS - 24,000/-',
    venue: 'Main Innovation Arena, Tech Campus Block-A',
  },
  participant: {
    id: 'HU27-P-0419',
    name: 'AARAV SHARMA',
    role: 'TEAM LEAD // FULL-STACK ARCHITECT',
    email: 'aarav.sharma@nextgen.edu.in',
    phone: '+91 98765 43210',
    college: 'National Institute of Frontier Technology',
    branch: 'Computer Science & Engineering',
    year: '3rd Year (B.Tech)',
    github: 'https://github.com/aarav-nextera',
    linkedin: 'https://linkedin.com/in/aarav-sharma-dev',
    portfolio: 'https://aarav.dev',
    tShirtSize: 'L',
    dietaryPreference: 'Veg',
    skills: ['TypeScript', 'React', 'Node.js', 'Edge AI', 'WebGL'],
    avatarUrl: createAvatarSvg('AS', '#B5122A'),
    bio: 'Building resilient distributed interfaces and real-time telemetry systems for next-generation civic infrastructure.',
    checkInStatus: 'Pre-Verified',
  },
  team: {
    id: 'TEAM-784',
    teamCode: 'HU27-VORTEX',
    name: 'CRIMSON VORTEX',
    domain: 'AI & AUTONOMOUS INFRASTRUCTURE',
    projectName: 'AEGIS GRID OS',
    projectSummary:
      'Autonomous micro-grid fault prediction and real-time emergency power routing mesh powered by edge telemetry nodes.',
    repoUrl: 'https://github.com/crimson-vortex/aegis-grid-os',
    maxMembers: 4,
    tableNumber: 'BAY-14 // SECTOR B',
    mentorAssigned: 'Dr. Vikramaditya Rao (Grid Systems)',
    members: [
      {
        id: 'HU27-P-0419',
        name: 'Aarav Sharma',
        role: 'Team Lead / Systems',
        email: 'aarav.sharma@nextgen.edu.in',
        avatarUrl: createAvatarSvg('Aarav Sharma', '#B5122A'),
        hasCustomAvatar: false,
        isLeader: true,
        status: 'Confirmed',
        skills: ['React', 'Node.js', 'Architecture'],
        college: 'National Institute of Frontier Technology',
        branch: 'Computer Science & Engineering',
        github: 'https://github.com/aarav-nextera',
        bio: 'Building resilient distributed interfaces and real-time telemetry systems for next-generation civic infrastructure.',
      },
      {
        id: 'HU27-P-0420',
        name: 'Meera Nair',
        role: 'ML & Telemetry Engineer',
        email: 'meera.nair@nextgen.edu.in',
        avatarUrl: createAvatarSvg('Meera Nair', '#D8D2C5'),
        hasCustomAvatar: false,
        isLeader: false,
        status: 'Confirmed',
        skills: ['PyTorch', 'Time-Series', 'Python'],
        college: 'National Institute of Frontier Technology',
        branch: 'AI & Data Science',
        github: 'https://github.com/meera-telemetry',
        bio: 'Designing low-latency anomaly forecasting pipelines for autonomous micro-grids.',
      },
      {
        id: 'HU27-P-0421',
        name: 'Rohan Kulkarni',
        role: 'Embedded & IoT Lead',
        email: 'rohan.k@nextgen.edu.in',
        avatarUrl: createAvatarSvg('Rohan Kulkarni', '#B5122A'),
        hasCustomAvatar: false,
        isLeader: false,
        status: 'Confirmed',
        skills: ['ESP32', 'MQTT', 'Rust'],
        college: 'National Institute of Frontier Technology',
        branch: 'Electronics & Communication',
        github: 'https://github.com/rohan-embedded',
        bio: 'Hardware-software co-design specialist working on deterministic edge mesh nodes.',
      },
      {
        id: 'HU27-P-0422',
        name: 'Ananya Verma',
        role: 'HUD / UX Designer',
        email: 'ananya.v@nextgen.edu.in',
        avatarUrl: createAvatarSvg('Ananya Verma', '#D8D2C5'),
        hasCustomAvatar: false,
        isLeader: false,
        status: 'Confirmed',
        skills: ['Design Systems', 'Canvas', 'Figma'],
        college: 'National Institute of Frontier Technology',
        branch: 'Human-Centered Computing',
        github: 'https://github.com/ananya-hud',
        bio: 'Crafting high-contrast mission interfaces and spatial telemetry visualizations.',
      },
    ],
  },
  ticket: {
    participantId: 'HU27-P-0419',
    ticketCode: 'HU27-PASS-0419-VX',
    passType: 'FULL ACCESS // 24-HR HACKER PASS',
    seatZone: 'SECTOR B — TABLE 14',
    qrPayload: JSON.stringify({
      event: 'HACKUTSAV_27',
      participantId: 'HU27-P-0419',
      ticketCode: 'HU27-PASS-0419-VX',
      team: 'CRIMSON VORTEX',
      status: 'CONFIRMED',
    }),
    registrationStatus: 'Confirmed',
    issuedAt: '2027-01-12T14:22:00+05:30',
    gatePassPin: '7492',
  },
  payment: {
    status: 'Verified',
    registrationStatus: 'Confirmed',
    feePerTeam: 800,
    currency: 'INR',
    lastUpdated: '2027-01-12T14:20:00+05:30',
    transactionRef: 'UTR-409827165432',
    upiId: 'hackutsav27@okaxis',
    verifiedBy: 'Finance Desk // Automated Recon #12',
    history: [
      {
        id: 'PAY-101',
        receiptNumber: 'RCPT-HU27-101',
        teamId: 'TEAM-784',
        teamName: 'CRIMSON VORTEX',
        memberCount: 4,
        upiId: 'hackutsav27@okaxis',
        utrNumber: 'UTR-409827165432',
        paymentDate: '12 Jan 2027',
        paymentTime: '02:15 PM IST',
        paidAtISO: '2027-01-12T14:15:00+05:30',
        date: '2027-01-12 14:15 IST',
        amount: 800,
        currency: 'INR',
        method: 'UPI Instant Transfer',
        transactionRef: 'UTR-409827165432',
        status: 'Verified',
        note: 'Team registration fee (4 members) verified & locked.',
        verifiedBy: 'Finance Desk // Automated Recon #12',
      },
    ],
  },
  schedule: [
    {
      id: 'SCH-01',
      day: 'DAY 01',
      dateLabel: '19 FEB 2027',
      time: '08:00 AM',
      endTime: '09:30 AM',
      title: 'Gate Check-In & Hardware Kit Issue',
      description: 'QR pass verification, biometric wristband sync, and workspace bay allocation.',
      venue: 'Atrium Command Desk',
      category: 'Check-In',
      progress: 'next',
      bookmarked: true,
    },
    {
      id: 'SCH-02',
      day: 'DAY 01',
      dateLabel: '19 FEB 2027',
      time: '09:30 AM',
      endTime: '10:30 AM',
      title: 'Opening Keynote & Problem Track Lock',
      description: 'Official briefing, track rules, API sponsor credits release, and countdown start.',
      venue: 'Main Innovation Arena',
      category: 'Ceremony',
      progress: 'upcoming',
      bookmarked: true,
    },
    {
      id: 'SCH-03',
      day: 'DAY 01',
      dateLabel: '19 FEB 2027',
      time: '10:30 AM',
      endTime: '04:00 PM',
      title: '24-Hour Build Sprint Commences',
      description: 'Hacking officially begins. Repository initialization and baseline architecture commit.',
      venue: 'Sector A & Sector B Bays',
      category: 'Coding',
      progress: 'upcoming',
      bookmarked: false,
    },
    {
      id: 'SCH-04',
      day: 'DAY 01',
      dateLabel: '19 FEB 2027',
      time: '04:00 PM',
      endTime: '06:00 PM',
      title: 'Checkpoint 01 — Mentor Architecture Review',
      description: '15-minute technical validation with assigned domain mentors.',
      venue: 'Bay-14 // Sector B',
      category: 'Mentoring',
      progress: 'upcoming',
      bookmarked: true,
    },
    {
      id: 'SCH-05',
      day: 'DAY 01',
      dateLabel: '19 FEB 2027',
      time: '11:30 PM',
      endTime: '01:00 AM',
      title: 'Midnight Prototype Audit & Energy Boost',
      description: 'Mid-sprint stability check and late-night refueling distribution.',
      venue: 'Central Hub',
      category: 'Break',
      progress: 'upcoming',
      bookmarked: false,
    },
    {
      id: 'SCH-06',
      day: 'DAY 02',
      dateLabel: '20 FEB 2027',
      time: '09:00 AM',
      endTime: '10:30 AM',
      title: 'Code Freeze & Final Submission Portal Lock',
      description: 'Final Git commit hash locked; demo video & pitch deck uploaded.',
      venue: 'Submission Console',
      category: 'Coding',
      progress: 'upcoming',
      bookmarked: true,
    },
    {
      id: 'SCH-07',
      day: 'DAY 02',
      dateLabel: '20 FEB 2027',
      time: '10:30 AM',
      endTime: '01:00 PM',
      title: 'Grand Jury Demo & Prize Ceremony',
      description: 'Top finalist live pitches, winner announcement, and 24,000/- prize handover.',
      venue: 'Main Innovation Arena',
      category: 'Judging',
      progress: 'upcoming',
      bookmarked: true,
    },
  ],
  foodSchedule: [
    {
      id: 'FOOD-01',
      day: '19 FEB 2027 (DAY 01)',
      mealType: 'Breakfast',
      time: '08:15 AM – 09:15 AM',
      venue: 'Refuel Deck — Ground Concourse',
      menu: ['Masala Poha & Sprouts', 'Idli Sambar', 'Artisan Filter Coffee / Chai', 'Fresh Fruit Cup'],
      redeemed: false,
      preferenceConfirmed: true,
    },
    {
      id: 'FOOD-02',
      day: '19 FEB 2027 (DAY 01)',
      mealType: 'Lunch',
      time: '01:00 PM – 02:15 PM',
      venue: 'Refuel Deck — Ground Concourse',
      menu: ['Jeera Pulao & Dal Tadka', 'Paneer / Chicken Kadai', 'Tandoori Roti', 'Mint Raita & Gulab Jamun'],
      redeemed: false,
      preferenceConfirmed: true,
    },
    {
      id: 'FOOD-03',
      day: '19 FEB 2027 (DAY 01)',
      mealType: 'High Tea',
      time: '05:30 PM – 06:15 PM',
      venue: 'Bay Corridor Station',
      menu: ['Crispy Samosa & Chutney', 'Grilled Veg Sandwich', 'Cold Brew & Ginger Tea'],
      redeemed: false,
      preferenceConfirmed: true,
    },
    {
      id: 'FOOD-04',
      day: '19 FEB 2027 (DAY 01)',
      mealType: 'Dinner',
      time: '08:30 PM – 09:45 PM',
      venue: 'Refuel Deck — Ground Concourse',
      menu: ['Hakka Noodles & Manchurian', 'Herb Rice & Makhani Gravy', 'Garlic Naan', 'Brownie'],
      redeemed: false,
      preferenceConfirmed: true,
    },
    {
      id: 'FOOD-05',
      day: '20 FEB 2027 (DAY 02)',
      mealType: 'Midnight Fuel',
      time: '12:30 AM – 01:30 AM',
      venue: 'Arena Coffee Bar',
      menu: ['Double Espresso Shots', 'Protein Bars', 'Hot Cup Noodles', 'Dark Chocolate'],
      redeemed: false,
      preferenceConfirmed: true,
    },
    {
      id: 'FOOD-06',
      day: '20 FEB 2027 (DAY 02)',
      mealType: 'Breakfast',
      time: '07:45 AM – 08:45 AM',
      venue: 'Refuel Deck — Ground Concourse',
      menu: ['Aloo Paratha & Curd', 'Upma', 'Hot Masala Chai & Juice'],
      redeemed: false,
      preferenceConfirmed: true,
    },
  ],
  announcements: [
    {
      id: 'ANN-01',
      title: 'REGISTRATION WINDOW & TEAM ROSTER LOCK',
      message:
        'Registration window runs Jan 01 – Feb 14, 2027 (45 days). Ensure all team member profiles and GitHub handles are finalized before Feb 14, 23:59 IST.',
      author: 'HACKUTSAV COMMAND',
      priority: 'critical',
      timestamp: '2 HOURS AGO',
      read: false,
      category: 'TIMELINE',
    },
    {
      id: 'ANN-02',
      title: 'BAY ALLOCATION & POWER TELEMETRY READY',
      message:
        'Sector B bays have been upgraded with dual gigabit fiber uplinks and dedicated surge-protected power rails for hardware prototypes.',
      author: 'INFRASTRUCTURE OPS',
      priority: 'update',
      timestamp: '6 HOURS AGO',
      read: false,
      category: 'LOGISTICS',
    },
    {
      id: 'ANN-03',
      title: '24 HRS — 24,000/- PRIZE POOL BREAKDOWN PUBLISHED',
      message:
        'Grand Winner takes 24,000/- direct cash bounty plus cloud credits and fast-track incubation interviews.',
      author: 'JURY & PARTNERS',
      priority: 'normal',
      timestamp: '1 DAY AGO',
      read: true,
      category: 'AWARDS',
    },
    {
      id: 'ANN-04',
      title: 'QR GATE PASS ACTIVATION COMPLETE',
      message:
        'Your digital pass HU27-PASS-0419-VX is active. Keep your unique Participant ID ready at Atrium Command Desk on 19 Feb 2027.',
      author: 'CHECK-IN SECURITY',
      priority: 'normal',
      timestamp: '2 DAYS AGO',
      read: true,
      category: 'PASS',
    },
  ],
  contactTickets: [
    {
      id: 'SUP-301',
      subject: 'Additional Power Strip for ESP32 Rig',
      category: 'Technical',
      message: 'Will Sector B Table 14 have 4 universal sockets for our sensor array?',
      status: 'Responded',
      createdAt: '2027-01-15 11:20 IST',
      reply: 'Confirmed! Each bay includes a 6-socket surge bar and a 12V bench supply on request.',
      senderName: 'AARAV SHARMA',
      participantId: 'HU27-P-0419',
      teamName: 'CRIMSON VORTEX',
      read: true,
    },
    {
      id: 'SUP-302',
      subject: 'Early Check-in for Outstation Team',
      category: 'Accommodation',
      message: 'Our train arrives at 06:30 AM on 19 Feb. Can we wait in the Atrium lounge?',
      status: 'Open',
      createdAt: '2027-01-19 08:40 IST',
      senderName: 'Kabir Mehta',
      participantId: 'HU27-P-0510',
      teamName: 'OBSIDIAN PULSE',
      read: false,
    },
  ],
  organizers: [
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
  ],
};

function ensureDb(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), 'utf-8');
  }
}

export function resolveAvatarForAccount(
  store: StoreSchema,
  accountId: string,
  displayName: string,
  crimsonAccent = true
): { avatarUrl: string; hasCustomAvatar: boolean } {
  const meta = store.avatars?.[accountId];
  if (meta) {
    const safeName = path.basename(meta.filename);
    const fullPath = path.join(AVATARS_DIR, safeName);
    if (fs.existsSync(fullPath)) {
      return {
        avatarUrl: `/api/avatars/${encodeURIComponent(accountId)}?v=${encodeURIComponent(meta.updatedAt)}`,
        hasCustomAvatar: true,
      };
    }
  }
  return {
    avatarUrl: createAvatarSvg(displayName, crimsonAccent ? '#B5122A' : '#D8D2C5'),
    hasCustomAvatar: false,
  };
}

export function syncAvatarsInStore(store: StoreSchema): StoreSchema {
  if (!store.avatars) store.avatars = {};
  if (!store.sessions) store.sessions = [];
  if (!store.participantAccounts || store.participantAccounts.length === 0) {
    store.participantAccounts = [
      {
        id: store.participant.id,
        email: store.participant.email.toLowerCase(),
        passwordHash: hashPasswordArgon2id(DEFAULT_BOOTSTRAP_PARTICIPANT_PASS),
        teamId: store.team.id,
        participant: structuredClone(store.participant),
        ticket: structuredClone(store.ticket),
        payment: structuredClone(store.payment),
      },
      {
        id: 'HU27-P-0510',
        email: 'kabir.m@tech.edu.in',
        passwordHash: hashPasswordArgon2id(DEFAULT_BOOTSTRAP_PARTICIPANT_PASS),
        teamId: 'TEAM-812',
        participant: {
          id: 'HU27-P-0510',
          name: 'KABIR MEHTA',
          role: 'TEAM LEAD // SECURITY ARCHITECT',
          email: 'kabir.m@tech.edu.in',
          phone: '+91 97111 22330',
          college: 'Apex Institute of Technology',
          branch: 'Cyber Security',
          year: '4th Year (B.Tech)',
          github: 'https://github.com/kabir-sentinel',
          linkedin: '',
          portfolio: '',
          tShirtSize: 'L',
          dietaryPreference: 'Veg',
          skills: ['Zero-Trust', 'Go', 'Network Security'],
          avatarUrl: createAvatarSvg('Kabir Mehta', '#B5122A'),
          hasCustomAvatar: false,
          bio: 'Zero-trust lateral threat containment engine builder.',
          checkInStatus: 'Pre-Verified',
        },
        ticket: {
          participantId: 'HU27-P-0510',
          ticketCode: 'HU27-PASS-0510-OB',
          passType: 'FULL ACCESS // 24-HR HACKER PASS',
          seatZone: 'SECTOR A — TABLE 07',
          qrPayload: JSON.stringify({
            event: 'HACKUTSAV_27',
            participantId: 'HU27-P-0510',
            ticketCode: 'HU27-PASS-0510-OB',
            team: 'OBSIDIAN PULSE',
            status: 'CONFIRMED',
          }),
          registrationStatus: 'Confirmed',
          issuedAt: '2027-01-14T09:42:00+05:30',
          gatePassPin: '8124',
        },
        payment: {
          status: 'Verified',
          registrationStatus: 'Confirmed',
          feePerTeam: 800,
          currency: 'INR',
          lastUpdated: '2027-01-14T09:40:00+05:30',
          transactionRef: 'UTR-519082341122',
          upiId: 'hackutsav27@okaxis',
          verifiedBy: 'Finance Desk // Batch #14',
          history: [
            {
              id: 'PAY-102',
              receiptNumber: 'RCPT-HU27-102',
              teamId: 'TEAM-812',
              teamName: 'OBSIDIAN PULSE',
              memberCount: 2,
              upiId: 'hackutsav27@okaxis',
              utrNumber: 'UTR-519082341122',
              paymentDate: '14 Jan 2027',
              paymentTime: '09:40 AM IST',
              paidAtISO: '2027-01-14T09:40:00+05:30',
              date: '2027-01-14 09:40 IST',
              amount: 800,
              currency: 'INR',
              method: 'UPI Instant Transfer',
              transactionRef: 'UTR-519082341122',
              status: 'Verified',
              note: 'Verified against Axis settlement batch #14.',
              verifiedBy: 'Finance Desk // Batch #14',
            },
          ],
        },
      },
      {
        id: 'HU27-P-0602',
        email: 'karthikeya@frontier.edu.in',
        passwordHash: hashPasswordArgon2id(DEFAULT_BOOTSTRAP_PARTICIPANT_PASS),
        teamId: 'TEAM-849',
        participant: {
          id: 'HU27-P-0602',
          name: 'KARTHIKEYA A.',
          role: 'TEAM LEAD // FINTECH AI',
          email: 'karthikeya@frontier.edu.in',
          phone: '+91 97222 88990',
          college: 'Frontier Engineering College',
          branch: 'Artificial Intelligence',
          year: '3rd Year (B.Tech)',
          github: 'https://github.com/karthikeya-quanta',
          linkedin: '',
          portfolio: '',
          tShirtSize: 'M',
          dietaryPreference: 'Veg',
          skills: ['AI', 'Automation', 'FinTech'],
          avatarUrl: createAvatarSvg('Karthikeya A', '#B5122A'),
          hasCustomAvatar: false,
          bio: 'Building duress-aware financial transaction anomaly shields.',
          checkInStatus: 'Not Checked In',
        },
        ticket: {
          participantId: 'HU27-P-0602',
          ticketCode: 'HU27-PASS-0602-CQ',
          passType: 'FULL ACCESS // 24-HR HACKER PASS',
          seatZone: 'SECTOR C — TABLE 21',
          qrPayload: JSON.stringify({
            event: 'HACKUTSAV_27',
            participantId: 'HU27-P-0602',
            ticketCode: 'HU27-PASS-0602-CQ',
            team: 'CRIMSON QUANTA',
            status: 'PENDING',
          }),
          registrationStatus: 'Pending',
          issuedAt: '2027-01-18T18:10:00+05:30',
          gatePassPin: '6029',
        },
        payment: {
          status: 'Pending',
          registrationStatus: 'Pending',
          feePerTeam: 800,
          currency: 'INR',
          lastUpdated: '2027-01-18T18:05:00+05:30',
          transactionRef: 'UTR-662019283746',
          upiId: 'hackutsav27@okaxis',
          verifiedBy: 'Pending Verification',
          history: [
            {
              id: 'PAY-103',
              receiptNumber: 'RCPT-HU27-103',
              teamId: 'TEAM-849',
              teamName: 'CRIMSON QUANTA',
              memberCount: 2,
              upiId: 'hackutsav27@okaxis',
              utrNumber: 'UTR-662019283746',
              paymentDate: '18 Jan 2027',
              paymentTime: '06:05 PM IST',
              paidAtISO: '2027-01-18T18:05:00+05:30',
              date: '2027-01-18 18:05 IST',
              amount: 800,
              currency: 'INR',
              method: 'UPI Instant Transfer',
              transactionRef: 'UTR-662019283746',
              status: 'Pending',
              note: 'Awaiting bank UTR reconciliation check.',
              verifiedBy: 'Pending Verification',
            },
          ],
        },
      },
    ];
  }

  // Sync primary account back to store.participant for backward compatibility
  const primaryAccount = store.participantAccounts.find((a) => a.id === store.participant.id);
  if (primaryAccount) {
    primaryAccount.participant = { ...primaryAccount.participant, ...store.participant };
    primaryAccount.email = primaryAccount.participant.email.toLowerCase();
  }

  // Resolve avatars for all participant accounts
  for (const acc of store.participantAccounts) {
    const av = resolveAvatarForAccount(store, acc.id, acc.participant.name, true);
    acc.participant.avatarUrl = av.avatarUrl;
    acc.participant.hasCustomAvatar = av.hasCustomAvatar;
  }

  const pAv = resolveAvatarForAccount(store, store.participant.id, store.participant.name, true);
  store.participant.avatarUrl = pAv.avatarUrl;
  store.participant.hasCustomAvatar = pAv.hasCustomAvatar;

  store.team.members = store.team.members.map((member) => {
    const mAv = resolveAvatarForAccount(store, member.id, member.name, member.isLeader);
    const isSelf = member.id === store.participant.id;
    return {
      ...member,
      avatarUrl: mAv.avatarUrl,
      hasCustomAvatar: mAv.hasCustomAvatar,
      college: member.college ?? (isSelf ? store.participant.college : 'National Institute of Frontier Technology'),
      branch: member.branch ?? (isSelf ? store.participant.branch : 'Engineering & Technology'),
      github: member.github ?? (isSelf ? store.participant.github : ''),
      bio: member.bio ?? (isSelf ? store.participant.bio : ''),
    };
  });

  // Keep primary team record in teamsRegistry synced with store.team
  const primaryTeam = store.teamsRegistry.find((t) => t.id === store.team.id);
  if (primaryTeam) {
    primaryTeam.name = store.team.name;
    primaryTeam.domain = store.team.domain;
    primaryTeam.projectName = store.team.projectName;
    primaryTeam.projectSummary = store.team.projectSummary;
    primaryTeam.repoUrl = store.team.repoUrl;
    primaryTeam.tableNumber = store.team.tableNumber;
    primaryTeam.mentorAssigned = store.team.mentorAssigned;
    primaryTeam.registrationStatus = store.payment.registrationStatus;
    primaryTeam.paymentStatus = store.payment.status;
    primaryTeam.members = store.team.members.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      email: m.email,
      phone: m.id === store.participant.id ? store.participant.phone : '+91 98000 00000',
      avatarUrl: m.avatarUrl,
      isLeader: m.isLeader,
      status: m.status,
      college: m.college ?? 'National Institute of Frontier Technology',
      branch: m.branch ?? 'Engineering & Technology',
    }));
  }

  // Resolve avatars across all teams & volunteers
  for (const team of store.teamsRegistry) {
    team.members = team.members.map((m) => {
      const av = resolveAvatarForAccount(store, m.id, m.name, m.isLeader);
      return { ...m, avatarUrl: av.avatarUrl };
    });
  }

  store.volunteers = store.volunteers.map((v) => {
    const vAv = resolveAvatarForAccount(store, v.id, v.name, v.active);
    return {
      ...v,
      avatarUrl: vAv.avatarUrl,
      hasCustomAvatar: vAv.hasCustomAvatar,
    };
  });

  // Rebuild participantsRegistry deterministically from teamsRegistry + participantAccounts
  store.participantsRegistry = store.teamsRegistry.flatMap((team) =>
    team.members.map((m) => {
      const acc = store.participantAccounts.find((a) => a.id === m.id);
      const pData = acc?.participant ?? (m.id === store.participant.id ? store.participant : undefined);
      return {
        id: m.id,
        name: pData ? pData.name : m.name,
        role: pData ? pData.role : m.role,
        email: pData ? pData.email : m.email,
        phone: pData ? pData.phone : m.phone,
        college: pData ? pData.college : m.college,
        branch: pData ? pData.branch : m.branch,
        year: pData ? pData.year : '3rd Year (B.Tech)',
        avatarUrl: m.avatarUrl,
        teamId: team.id,
        teamName: team.name,
        registrationStatus: team.registrationStatus,
        paymentStatus: team.paymentStatus,
        checkInStatus: pData ? pData.checkInStatus : 'Pre-Verified',
      };
    })
  );

  // Enrich & normalize payment records with authoritative team details (memberCount, teamName, date/time)
  const enrichPaymentRecord = (
    rec: PaymentRecord,
    teamId: string,
    defaultUpiId: string,
    defaultVerifiedBy: string
  ): PaymentRecord => {
    const teamRec = store.teamsRegistry.find((t) => t.id === teamId);
    const parsedDT = parseLegacyPaymentDateTime(rec.date, rec.paidAtISO);
    const utr = rec.utrNumber || rec.transactionRef;
    return {
      ...rec,
      receiptNumber: deriveReceiptNumber(rec.id, rec.receiptNumber),
      teamId,
      teamName: teamRec?.name ?? rec.teamName ?? 'TEAM',
      memberCount: teamRec ? teamRec.members.length : rec.memberCount ?? 1,
      upiId: rec.upiId || defaultUpiId,
      utrNumber: utr,
      transactionRef: rec.transactionRef || utr,
      paymentDate: rec.paymentDate || parsedDT.paymentDate,
      paymentTime: rec.paymentTime || parsedDT.paymentTime,
      verifiedBy: rec.verifiedBy || defaultVerifiedBy,
    };
  };

  store.paymentsRegistry = store.paymentsRegistry.map((p) => {
    const teamRec = store.teamsRegistry.find((t) => t.id === p.teamId);
    const parsedDT = parseLegacyPaymentDateTime(p.date, p.paidAtISO);
    const utr = p.utrNumber || p.transactionRef;
    return {
      ...p,
      receiptNumber: deriveReceiptNumber(p.id, p.receiptNumber),
      teamName: teamRec?.name ?? p.teamName,
      memberCount: teamRec ? teamRec.members.length : p.memberCount ?? 1,
      upiId: p.upiId || store.payment.upiId || 'hackutsav27@okaxis',
      utrNumber: utr,
      paymentDate: p.paymentDate || parsedDT.paymentDate,
      paymentTime: p.paymentTime || parsedDT.paymentTime,
      verifiedBy:
        p.verifiedBy ||
        (p.status === 'Verified' ? 'Finance Desk // Verified' : 'Pending Verification'),
    };
  });

  store.payment.history = store.payment.history.map((rec) =>
    enrichPaymentRecord(rec, store.team.id, store.payment.upiId, store.payment.verifiedBy)
  );

  for (const acc of store.participantAccounts) {
    acc.payment.history = acc.payment.history
      .filter((rec) => !rec.teamId || rec.teamId === acc.teamId)
      .map((rec) =>
        enrichPaymentRecord(rec, acc.teamId, acc.payment.upiId, acc.payment.verifiedBy)
      );
  }

  return store;
}

function buildIsolatedTeamPayment(
  synced: StoreSchema,
  account: StoredParticipantAccount
): PaymentInfo {
  const teamRec = synced.teamsRegistry.find((t) => t.id === account.teamId);
  const teamName = teamRec?.name ?? synced.team.name;
  const memberCount = teamRec ? teamRec.members.length : 1;
  const defaultUpi = account.payment.upiId || synced.payment.upiId || 'hackutsav27@okaxis';

  // Authoritative payment records strictly scoped to account.teamId
  const registryRecords: PaymentRecord[] = synced.paymentsRegistry
    .filter((p) => p.teamId === account.teamId)
    .map((p) => {
      const normalizedStatus: PaymentStatus =
        p.status === 'Verified' ? 'Verified' : p.status === 'Rejected' || p.status === 'Failed' ? 'Rejected' : 'Pending';
      const parsedDT = parseLegacyPaymentDateTime(p.date, p.paidAtISO);
      return {
        id: p.id,
        receiptNumber: deriveReceiptNumber(p.id, p.receiptNumber),
        teamId: account.teamId,
        teamName,
        memberCount,
        upiId: p.upiId || defaultUpi,
        utrNumber: p.utrNumber || p.transactionRef,
        paymentDate: p.paymentDate || parsedDT.paymentDate,
        paymentTime: p.paymentTime || parsedDT.paymentTime,
        paidAtISO: p.paidAtISO,
        date: p.date,
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        transactionRef: p.transactionRef,
        status: normalizedStatus,
        note: p.note,
        verifiedBy: p.verifiedBy || account.payment.verifiedBy,
      };
    });

  const historyMap = new Map<string, PaymentRecord>();
  for (const r of registryRecords) {
    historyMap.set(r.id, r);
  }
  for (const h of account.payment.history) {
    if ((!h.teamId || h.teamId === account.teamId) && !historyMap.has(h.id)) {
      historyMap.set(h.id, {
        ...h,
        teamId: account.teamId,
        teamName,
        memberCount,
      });
    }
  }

  const mergedHistory = Array.from(historyMap.values());
  const verifiedRec = mergedHistory.find((r) => r.status === 'Verified');
  const latestRec = verifiedRec ?? mergedHistory[0];

  const teamRegStatus = teamRec?.registrationStatus ?? account.payment.registrationStatus;
  const teamPayStatus: PaymentStatus = verifiedRec
    ? 'Verified'
    : teamRec?.paymentStatus === 'Rejected' || teamRec?.paymentStatus === 'Failed'
    ? 'Rejected'
    : latestRec?.status ?? account.payment.status;

  return {
    ...account.payment,
    registrationStatus: teamRegStatus,
    status: teamPayStatus,
    transactionRef: latestRec?.transactionRef ?? account.payment.transactionRef,
    verifiedBy: latestRec?.verifiedBy ?? account.payment.verifiedBy,
    history: mergedHistory,
  };
}

export function toTeamPaymentStatusPayload(
  store: StoreSchema,
  participantId: string
): PaymentStatusPayload | null {
  const synced = syncAvatarsInStore(structuredClone(store));
  const account = synced.participantAccounts.find((a) => a.id === participantId);
  if (!account) return null;

  const teamRec = synced.teamsRegistry.find((t) => t.id === account.teamId);
  const isolatedPayment = buildIsolatedTeamPayment(synced, account);
  const state = resolveRegistrationPaymentState(
    isolatedPayment.registrationStatus,
    isolatedPayment.status
  );
  const verifiedRecord = state.canDownloadReceipt
    ? isolatedPayment.history.find((h) => h.status === 'Verified') ?? null
    : null;

  return {
    condition: state.condition,
    statusLabel: state.statusLabel,
    canDownloadReceipt: state.canDownloadReceipt,
    teamId: account.teamId,
    teamName: teamRec?.name ?? 'TEAM',
    memberCount: teamRec ? teamRec.members.length : 1,
    payment: isolatedPayment,
    verifiedRecord,
  };
}

export function toParticipantPayloadForAccount(
  store: StoreSchema,
  participantId: string
): DashboardPayload | null {
  const synced = syncAvatarsInStore(structuredClone(store));
  const account = synced.participantAccounts.find((a) => a.id === participantId);
  if (!account) return null;

  const teamRec = synced.teamsRegistry.find((t) => t.id === account.teamId);
  const isolatedPayment = buildIsolatedTeamPayment(synced, account);
  const syncedTicket: TicketInfo = {
    ...account.ticket,
    registrationStatus: isolatedPayment.registrationStatus,
  };
  const resolvedTeam: TeamInfo =
    account.teamId === synced.team.id
      ? synced.team
      : teamRec
      ? {
          id: teamRec.id,
          teamCode: teamRec.teamCode,
          name: teamRec.name,
          domain: teamRec.domain,
          projectName: teamRec.projectName,
          projectSummary: teamRec.projectSummary,
          repoUrl: teamRec.repoUrl,
          maxMembers: 4,
          tableNumber: teamRec.tableNumber,
          mentorAssigned: teamRec.mentorAssigned,
          members: teamRec.members.map((m) => ({
            id: m.id,
            name: m.name,
            role: m.role,
            email: m.email,
            avatarUrl: m.avatarUrl,
            hasCustomAvatar: Boolean(synced.avatars[m.id]),
            isLeader: m.isLeader,
            status: m.status,
            skills: ['Full-Stack'],
            college: m.college,
            branch: m.branch,
            github: '',
            bio: '',
          })),
        }
      : synced.team;

  return {
    authenticated: true,
    eventConfig: synced.eventConfig,
    eventTimer: computeLiveTimerSnapshot(synced.eventTimer),
    participant: account.participant,
    team: resolvedTeam,
    ticket: syncedTicket,
    payment: isolatedPayment,
    schedule: synced.schedule,
    foodSchedule: synced.foodSchedule,
    announcements: synced.announcements,
    contactTickets: synced.contactTickets.filter(
      (t) => !t.participantId || t.participantId === account.id
    ),
    participantRequests: synced.participantRequests.filter(
      (r) => r.participantId === account.id
    ),
    organizers: synced.organizers,
  };
}

export function sanitizeVolunteer(v: StoredVolunteerAccount): VolunteerProfile {
  const { passwordHash: _omitPass, ...safeVolunteer } = v;
  return safeVolunteer;
}

export function sanitizeAdmin(a: StoredAdminAccount): AdminProfile {
  const { passwordHash: _omitPass, ...safeAdmin } = a;
  return safeAdmin;
}

export function toPublicPayload(store: StoreSchema): DashboardPayload {
  const synced = syncAvatarsInStore(structuredClone(store));
  return {
    authenticated: synced.authenticated,
    eventConfig: synced.eventConfig,
    eventTimer: computeLiveTimerSnapshot(synced.eventTimer),
    participant: synced.participant,
    team: synced.team,
    ticket: synced.ticket,
    payment: synced.payment,
    schedule: synced.schedule,
    foodSchedule: synced.foodSchedule,
    announcements: synced.announcements,
    contactTickets: synced.contactTickets.filter(
      (t) => !t.participantId || t.participantId === synced.participant.id
    ),
    participantRequests: synced.participantRequests.filter(
      (r) => r.participantId === synced.participant.id
    ),
    organizers: synced.organizers,
  };
}

export function toVolunteerPayload(store: StoreSchema, volunteerId: string): VolunteerDashboardPayload | null {
  const synced = syncAvatarsInStore(structuredClone(store));
  const volunteer = synced.volunteers.find((v) => v.id === volunteerId);
  if (!volunteer || !volunteer.active) return null;
  return {
    authenticated: true,
    volunteer: sanitizeVolunteer(volunteer),
    eventConfig: synced.eventConfig,
    eventTimer: computeLiveTimerSnapshot(synced.eventTimer),
    schedule: synced.schedule,
    announcements: synced.announcements,
  };
}

export function toAdminPayload(store: StoreSchema): AdminDashboardPayload {
  const synced = syncAvatarsInStore(structuredClone(store));
  const stats: AdminOverviewStats = {
    totalTeams: synced.teamsRegistry.length,
    totalParticipants: synced.participantsRegistry.length,
    totalVolunteers: synced.volunteers.length,
    confirmedRegistrations: synced.teamsRegistry.filter((t) => t.registrationStatus === 'Confirmed').length,
    pendingRegistrations: synced.teamsRegistry.filter((t) => t.registrationStatus === 'Pending').length,
    verifiedPayments: synced.paymentsRegistry.filter((p) => p.status === 'Verified').length,
    pendingPayments: synced.paymentsRegistry.filter((p) => p.status === 'Pending').length,
    totalCollectedAmount: synced.paymentsRegistry
      .filter((p) => p.status === 'Verified')
      .reduce((sum, p) => sum + p.amount, 0),
    currency: 'INR',
    unreadContactMessages: synced.contactTickets.filter((m) => !m.read).length,
    openParticipantRequests: synced.participantRequests.filter(
      (r) => r.status === 'New' || r.status === 'Under Review'
    ).length,
  };

  return {
    authenticated: true,
    admin: sanitizeAdmin(synced.adminAccount),
    stats,
    eventConfig: synced.eventConfig,
    eventTimer: computeLiveTimerSnapshot(synced.eventTimer),
    teams: synced.teamsRegistry,
    participants: synced.participantsRegistry,
    payments: synced.paymentsRegistry,
    paymentAuditLog: synced.paymentAuditLog,
    schedule: synced.schedule,
    requests: synced.participantRequests,
    contactMessages: synced.contactTickets,
    announcements: synced.announcements,
    volunteers: synced.volunteers.map(sanitizeVolunteer),
  };
}

export function readDb(): StoreSchema {
  ensureDb();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    const defaults = structuredClone(DEFAULT_DB);
    const merged: StoreSchema = {
      ...defaults,
      ...parsed,
      avatars: parsed.avatars ?? {},
      sessions: parsed.sessions ?? [],
      adminAccount: parsed.adminAccount ?? defaults.adminAccount,
      volunteers: parsed.volunteers ?? defaults.volunteers,
      participantAccounts: parsed.participantAccounts ?? defaults.participantAccounts,
      eventTimer: parsed.eventTimer ?? defaults.eventTimer,
      teamsRegistry: parsed.teamsRegistry ?? defaults.teamsRegistry,
      paymentsRegistry: parsed.paymentsRegistry ?? defaults.paymentsRegistry,
      paymentAuditLog: parsed.paymentAuditLog ?? defaults.paymentAuditLog,
      participantRequests: parsed.participantRequests ?? defaults.participantRequests,
    };
    return syncAvatarsInStore(merged);
  } catch {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), 'utf-8');
    return syncAvatarsInStore(structuredClone(DEFAULT_DB));
  }
}

export function writeDb(data: StoreSchema): StoreSchema {
  ensureDb();
  const synced = syncAvatarsInStore(data);
  fs.writeFileSync(DB_FILE, JSON.stringify(synced, null, 2), 'utf-8');
  return synced;
}

export function resetDb(): StoreSchema {
  ensureDb();
  const fresh = syncAvatarsInStore(structuredClone(DEFAULT_DB));
  fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2), 'utf-8');
  return fresh;
}
