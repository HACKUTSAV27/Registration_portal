import React from 'react';
import { AnimatedMotionCircle } from '../../components/AnimatedMotionCircle';
import {
  IconCalendar,
  IconContact,
  IconPayment,
  IconRequests,
  IconTeam,
  IconTimer,
  IconUsers,
} from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import type { AdminDashboardPayload, AdminNavSection } from '../../types/dashboard';

export interface AdminOverviewViewProps {
  data: AdminDashboardPayload;
  clockSkewMs: number;
  onNavigate: (nav: AdminNavSection) => void;
}

export const AdminOverviewView: React.FC<AdminOverviewViewProps> = ({
  data,
  clockSkewMs,
  onNavigate,
}) => {
  const { stats, eventTimer, schedule, requests, contactMessages } = data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="hu-hero-grid">
        {/* Left: Command Metrics Stack */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <MetallicCard featured>
            <div style={{ fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.2em', color: 'var(--hu-crimson-bright)' }}>
              HACKUTSAV ADMIN // COMMAND OVERVIEW
            </div>
            <h1 className="hu-metallic-text" style={{ margin: '6px 0 4px', fontSize: '1.35rem', fontWeight: 800 }}>
              EVENT OPERATIONS
            </h1>
            <div style={{ fontSize: '0.68rem', color: '#99969A', letterSpacing: '0.08em' }}>
              LIVE BACKEND TELEMETRY · {data.admin.username}
            </div>
          </MetallicCard>

          <div className="hu-two-col" style={{ gap: '12px' }}>
            <MetallicCard interactive title="TEAMS" icon={<IconTeam size={15} color="var(--hu-crimson-bright)" />} style={{ padding: '14px' }}>
              <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1.45rem', fontWeight: 800 }}>
                {stats.totalTeams}
              </div>
              <div style={{ fontSize: '0.6rem', color: '#99969A', marginTop: '4px' }}>
                {stats.confirmedRegistrations} CONFIRMED · {stats.pendingRegistrations} PENDING
              </div>
            </MetallicCard>

            <MetallicCard interactive title="PARTICIPANTS" icon={<IconUsers size={15} color="var(--hu-crimson-bright)" />} style={{ padding: '14px' }}>
              <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1.45rem', fontWeight: 800 }}>
                {stats.totalParticipants}
              </div>
              <div style={{ fontSize: '0.6rem', color: '#99969A', marginTop: '4px' }}>
                {stats.totalVolunteers} HACKCREW VOLUNTEERS
              </div>
            </MetallicCard>
          </div>
        </div>

        {/* Center: Shared Event Timer inside AnimatedMotionCircle */}
        <div className="hu-hero-center hu-countdown-stage">
          <AnimatedMotionCircle
            mode="eventTimer"
            eventTimer={eventTimer}
            clockSkewMs={clockSkewMs}
            headingText="HACKUTSAV ADMIN"
          />
        </div>

        {/* Right: Collection & Payment Telemetry */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <MetallicCard
            featured
            interactive
            title="TOTAL COLLECTED"
            icon={<IconPayment size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('payments')}>
                LEDGER
              </MetallicButton>
            }
          >
            <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1.55rem', fontWeight: 900 }}>
              {stats.currency} {stats.totalCollectedAmount.toLocaleString('en-IN')}/-
            </div>
            <div style={{ fontSize: '0.64rem', color: '#99969A', marginTop: '6px' }}>
              {stats.verifiedPayments} VERIFIED · {stats.pendingPayments} PENDING VERIFICATION
            </div>
          </MetallicCard>

          <MetallicCard
            interactive
            title="SHARED TIMER CONTROLS"
            icon={<IconTimer size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" onClick={() => onNavigate('timer')}>
                OPEN CONSOLE
              </MetallicButton>
            }
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <StatusIndicator
                label={eventTimer.status.toUpperCase()}
                tone={eventTimer.status === 'running' ? 'active' : eventTimer.status === 'completed' ? 'confirmed' : 'pending'}
              />
              <span style={{ fontSize: '0.62rem', color: '#99969A' }}>
                UPDATED BY: <strong style={{ color: '#D8D2C5' }}>{eventTimer.updatedBy}</strong>
              </span>
            </div>
          </MetallicCard>
        </div>
      </div>

      {/* Operations Feed Row */}
      <div className="hu-telemetry-grid">
        <div className="hu-col-4">
          <MetallicCard
            title="UPCOMING SCHEDULE"
            icon={<IconCalendar size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('schedule')}>
                MANAGE
              </MetallicButton>
            }
            style={{ height: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {schedule.slice(0, 4).map((s) => (
                <div key={s.id} style={{ padding: '10px', background: 'rgba(9,6,8,0.72)', border: '1px solid rgba(153,150,154,0.16)' }}>
                  <div className="hu-tabular" style={{ fontSize: '0.6rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>
                    {s.day} // {s.time}
                  </div>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#D8D2C5', marginTop: '3px' }}>{s.title}</div>
                  <div style={{ fontSize: '0.62rem', color: '#99969A', marginTop: '2px' }}>{s.venue}</div>
                </div>
              ))}
            </div>
          </MetallicCard>
        </div>

        <div className="hu-col-4">
          <MetallicCard
            title="RECENT PARTICIPANT REQUESTS"
            subtitle={`${stats.openParticipantRequests} ACTIVE`}
            icon={<IconRequests size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('requests')}>
                QUEUE
              </MetallicButton>
            }
            style={{ height: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {requests.slice(0, 4).map((r) => (
                <div key={r.id} style={{ padding: '10px', background: 'rgba(9,6,8,0.72)', border: '1px solid rgba(var(--hu-accent-deep-rgb),0.28)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>{r.teamName}</span>
                    <StatusIndicator compact label={r.status} tone={r.status === 'Resolved' ? 'confirmed' : r.status === 'Rejected' ? 'rejected' : 'pending'} />
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#D8D2C5', marginTop: '4px' }}>{r.message}</div>
                </div>
              ))}
            </div>
          </MetallicCard>
        </div>

        <div className="hu-col-4">
          <MetallicCard
            title="RECENT CONTACT MESSAGES"
            subtitle={`${stats.unreadContactMessages} UNREAD`}
            icon={<IconContact size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('contacts')}>
                INBOX
              </MetallicButton>
            }
            style={{ height: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {contactMessages.slice(0, 4).map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: '10px',
                    background: m.read ? 'rgba(9,6,8,0.72)' : 'rgba(var(--hu-panel-tint-rgb),0.45)',
                    border: m.read ? '1px solid rgba(153,150,154,0.16)' : '1px solid rgba(var(--hu-accent-rgb),0.55)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '0.62rem', color: 'var(--hu-crimson-bright)', fontWeight: 700 }}>{m.senderName ?? 'PARTICIPANT'}</span>
                    <StatusIndicator compact label={m.status} tone={m.status === 'Resolved' || m.status === 'Responded' ? 'confirmed' : 'pending'} />
                  </div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#D8D2C5', marginTop: '4px' }}>{m.subject}</div>
                  <div style={{ fontSize: '0.64rem', color: '#99969A', marginTop: '2px' }}>{m.createdAt}</div>
                </div>
              ))}
            </div>
          </MetallicCard>
        </div>
      </div>
    </div>
  );
};
