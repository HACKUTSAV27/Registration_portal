import type { RegistrationStatus, TeamInfo, TeamMember } from './dashboard';

export interface TeamTicketPass {
  participantId: string;
  ticketCode: string;
  qrPayload: string;
  passType: string;
  registrationStatus: RegistrationStatus;
  gatePassPin?: string;
}

export interface TeamTicketMember {
  member: TeamMember;
  pass: TeamTicketPass;
}

export interface TeamTicketData {
  /** Authenticated participant ID, used to place their own pass first. */
  currentParticipantId?: string;
  /** Team payment state; passes are shown only after payment verification. */
  paymentStatus?: 'Verified' | 'Pending' | 'Failed' | 'Rejected' | 'Refunded';
  team: TeamInfo;
  passes: TeamTicketMember[];
}
