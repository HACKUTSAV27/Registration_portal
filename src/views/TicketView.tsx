import React, { useState } from 'react';
import QRCode from 'qrcode';
import type { Participant, TeamInfo, TicketInfo } from '../types/dashboard';
import { IconTicket } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { QRCodeMatrix } from '../components/QRCodeMatrix';
import { StatusIndicator } from '../components/StatusIndicator';

export interface TicketViewProps {
  participant: Participant;
  team: TeamInfo;
  ticket: TicketInfo | null;
}

export const TicketView: React.FC<TicketViewProps> = ({ participant, team, ticket }) => {
  const [copied, setCopied] = useState(false);

  if (!ticket) {
    return (
      <MetallicCard
        featured
        title="OFFICIAL HACKUTSAV '27 GATE PASS"
        subtitle="PAYMENT VERIFICATION REQUIRED"
        icon={<IconTicket size={17} color="var(--hu-crimson-bright)" />}
        headerRight={<StatusIndicator label="LOCKED" tone="pending" />}
      >
        <div
          style={{
            padding: '16px',
            background: 'rgba(var(--hu-panel-tint-rgb),0.45)',
            border: '1px solid rgba(var(--hu-accent-rgb),0.45)',
            color: '#D8D2C5',
            fontSize: '0.84rem',
            lineHeight: 1.6,
          }}
        >
          Your team&apos;s payment has not been verified yet. Digital gate passes and QR codes will appear here once payment is completed.
        </div>
      </MetallicCard>
    );
  }

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(ticket.participantId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownloadQr = async () => {
    try {
      const url = await QRCode.toDataURL(ticket.qrPayload, {
        width: 600,
        margin: 2,
        color: { dark: '#050506', light: '#D8D2C5' },
      });
      const link = document.createElement('a');
      link.href = url;
      link.download = `${ticket.ticketCode}.png`;
      link.click();
    } catch {
      // ignore
    }
  };

  return (
    <MetallicCard
      featured
      title="OFFICIAL HACKUTSAV '27 GATE PASS"
      subtitle={ticket.passType}
      icon={<IconTicket size={17} color="var(--hu-crimson-bright)" />}
      headerRight={
        <StatusIndicator
          label={`REGISTRATION: ${ticket.registrationStatus}`}
          tone={ticket.registrationStatus === 'Confirmed' ? 'confirmed' : 'pending'}
        />
      }
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '24px',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '14px' }}>
          <QRCodeMatrix value={ticket.qrPayload} size={210} />
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <MetallicButton size="sm" onClick={handleDownloadQr}>
              DOWNLOAD QR PASS
            </MetallicButton>
            <MetallicButton size="sm" variant="secondary" onClick={handleCopyId}>
              {copied ? 'ID COPIED' : 'COPY PARTICIPANT ID'}
            </MetallicButton>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="hu-two-col">
            <div style={{ padding: '12px', background: 'rgba(9,6,8,0.75)', border: '1px solid rgba(var(--hu-accent-deep-rgb),0.35)' }}>
              <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>PARTICIPANT ID</div>
              <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1rem', fontWeight: 800, marginTop: '4px' }}>
                {ticket.participantId}
              </div>
            </div>
            <div style={{ padding: '12px', background: 'rgba(9,6,8,0.75)', border: '1px solid rgba(var(--hu-accent-deep-rgb),0.35)' }}>
              <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>GATE PASS PIN</div>
              <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1rem', fontWeight: 800, marginTop: '4px' }}>
                {ticket.gatePassPin}
              </div>
            </div>
          </div>

          <div className="hu-two-col">
            <div style={{ padding: '12px', background: 'rgba(9,6,8,0.75)', border: '1px solid rgba(153,150,154,0.2)' }}>
              <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>HOLDER</div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#D8D2C5', marginTop: '4px' }}>
                {participant.name}
              </div>
            </div>
            <div style={{ padding: '12px', background: 'rgba(9,6,8,0.75)', border: '1px solid rgba(153,150,154,0.2)' }}>
              <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>ASSIGNED TEAM</div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#D8D2C5', marginTop: '4px' }}>
                {team.name}
              </div>
            </div>
          </div>

          <div style={{ padding: '12px', background: 'rgba(var(--hu-panel-tint-rgb),0.45)', border: '1px solid rgba(var(--hu-accent-rgb),0.45)' }}>
            <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>ALLOCATED BAY & EVENT DATE</div>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#D8D2C5', marginTop: '4px' }}>
              {ticket.seatZone} // 19 FEBRUARY 2027 (08:00 AM CHECK-IN)
            </div>
          </div>
        </div>
      </div>
    </MetallicCard>
  );
};
