import React, { useEffect, useState } from 'react';
import type { DashboardPayload, NavSection } from '../types/dashboard';
import { AnimatedMotionCircle } from '../components/AnimatedMotionCircle';
import {
  IconAnnouncements,
  IconCalendar,
  IconLightning,
  IconPayment,
  IconTeam,
  IconTicket,
} from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { QRCodeMatrix } from '../components/QRCodeMatrix';
import { StatusIndicator, type IndicatorTone } from '../components/StatusIndicator';
import { buildDefaultAvatarUrl } from '../utils/avatar';
import { computeLiveEventTimerDisplay } from '../utils/countdown';

export interface DashboardOverviewProps {
  data: DashboardPayload;
  clockSkewMs?: number;
  onNavigate: (nav: NavSection) => void;
  onMarkAnnouncementRead: (id: string) => void;
}

function mapRegistrationTone(status: string): IndicatorTone {
  return status === 'Confirmed' ? 'confirmed' : 'pending';
}

function mapPaymentTone(status: string): IndicatorTone {
  if (status === 'Verified') return 'confirmed';
  if (status === 'Rejected') return 'rejected';
  return 'pending';
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  data,
  clockSkewMs = 0,
  onNavigate,
  onMarkAnnouncementRead,
}) => {
  const { eventConfig, eventTimer, participant, team, ticket, payment, schedule, announcements } = data;
  const unreadCount = announcements.filter((a) => !a.read).length;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const sharedTimerView = eventTimer
    ? computeLiveEventTimerDisplay(eventTimer, nowMs, clockSkewMs)
    : null;

  return (
    <div>
      {/* HERO COMMAND ROW: Welcome + Countdown Centerpiece + Date/Prize Stack */}
      <div className="hu-hero-grid">
        {/* Left Column: Welcome + Registration/Payment Status Panels */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <MetallicCard featured>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.64rem',
                  fontWeight: 700,
                  letterSpacing: '0.2em',
                  color: 'var(--hu-crimson-bright)',
                }}
              >
                <span
                  style={{
                    width: '8px',
                    height: '8px',
                    background: 'var(--hu-crimson-bright)',
                    boxShadow: '0 0 10px var(--hu-crimson-bright)',
                  }}
                />
                PARTICIPANT DASHBOARD
              </div>

              <div
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  letterSpacing: '0.18em',
                  color: '#99969A',
                }}
              >
                WELCOME BACK
              </div>

              <h1
                className="hu-metallic-text"
                style={{
                  margin: 0,
                  fontSize: 'clamp(1.35rem, 2.2vw, 1.9rem)',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  lineHeight: 1.15,
                }}
              >
                {participant.name}
              </h1>

              <div
                style={{
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  letterSpacing: '0.16em',
                  color: '#D8D2C5',
                  marginTop: '2px',
                }}
              >
                READY FOR THE NEXT ERA?
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  marginTop: '8px',
                  fontSize: '0.66rem',
                  color: '#99969A',
                  letterSpacing: '0.1em',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                  <span>ID: <strong style={{ color: '#D8D2C5' }} className="hu-tabular">{participant.id}</strong></span>
                  <span>//</span>
                  <span>TEAM: <strong style={{ color: '#D8D2C5' }}>{team.name}</strong></span>
                </div>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('about');
                  }}
                  style={{
                    color: 'var(--hu-crimson-bright)',
                    fontSize: '0.64rem',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textDecoration: 'none',
                    borderBottom: '1px solid rgba(var(--hu-accent-rgb), 0.55)',
                    paddingBottom: '2px',
                  }}
                >
                  ABOUT HACKUTSAV →
                </a>
              </div>
            </div>
          </MetallicCard>

          {/* Two Separate Status Panels: Registration & Payment */}
          <div className="hu-two-col" style={{ gap: '14px' }}>
            <MetallicCard
              interactive
              title="REGISTRATION"
              icon={<IconTicket size={15} color="var(--hu-crimson-bright)" />}
              style={{ padding: '15px 16px' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <StatusIndicator
                  label={payment.registrationStatus}
                  tone={mapRegistrationTone(payment.registrationStatus)}
                />
                <div style={{ fontSize: '0.64rem', color: '#99969A', letterSpacing: '0.08em' }}>
                  {ticket?.seatZone || team.tableNumber}
                </div>
              </div>
            </MetallicCard>

            <MetallicCard
              interactive
              title="PAYMENT"
              icon={<IconPayment size={15} color="var(--hu-crimson-bright)" />}
              style={{ padding: '15px 16px' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <StatusIndicator
                  label={payment.status}
                  tone={mapPaymentTone(payment.status)}
                />
                <div
                  className="hu-tabular"
                  style={{ fontSize: '0.64rem', color: '#99969A', letterSpacing: '0.08em' }}
                >
                  REF: {payment.transactionRef}
                </div>
              </div>
            </MetallicCard>
          </div>
        </div>

        {/* Centerpiece: Server-Synced Shared Event Timer inside AnimatedMotionCircle */}
        <div className="hu-hero-center hu-countdown-stage">
          <AnimatedMotionCircle
            mode={eventTimer ? 'eventTimer' : 'registration'}
            eventTimer={eventTimer}
            clockSkewMs={clockSkewMs}
            registrationOpenISO={eventConfig.registrationOpenISO}
            registrationCloseISO={eventConfig.registrationCloseISO}
            headingText="HACKUTSAV '27"
          />
        </div>

        {/* Right Column: Two Event Date Panels + Prize Highlight Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <MetallicCard
            interactive
            title="REGISTRATION WINDOW"
            icon={<IconCalendar size={16} color="var(--hu-crimson-bright)" />}
            style={{ padding: '16px 18px' }}
          >
            <div
              className="hu-metallic-text hu-tabular"
              style={{
                fontSize: 'clamp(0.98rem, 1.35vw, 1.18rem)',
                fontWeight: 800,
                letterSpacing: '0.1em',
              }}
            >
              JAN 01 – FEB 14, 2027
            </div>
            <div style={{ fontSize: '0.65rem', color: '#99969A', marginTop: '6px', letterSpacing: '0.1em' }}>
              45-DAY OFFICIAL REGISTRATION PERIOD
            </div>
          </MetallicCard>

          <MetallicCard
            interactive
            title="HACKATHON DATE"
            icon={<IconCalendar size={16} color="var(--hu-crimson-bright)" />}
            style={{ padding: '16px 18px' }}
          >
            <div
              className="hu-metallic-text hu-tabular"
              style={{
                fontSize: 'clamp(1.02rem, 1.4vw, 1.24rem)',
                fontWeight: 800,
                letterSpacing: '0.1em',
              }}
            >
              19 FEBRUARY 2027
            </div>
            <div style={{ fontSize: '0.65rem', color: '#99969A', marginTop: '6px', letterSpacing: '0.1em' }}>
              {eventConfig.venue}
            </div>
          </MetallicCard>

          {/* Prize Highlight Card */}
          <MetallicCard
            featured
            interactive
            style={{
              padding: '18px',
              background:
                'linear-gradient(145deg, rgba(64, 4, 15, 0.72) 0%, rgba(12, 5, 7, 0.94) 100%)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <div
                  style={{
                    fontSize: '0.62rem',
                    fontWeight: 700,
                    letterSpacing: '0.18em',
                    color: 'var(--hu-crimson-bright)',
                    marginBottom: '6px',
                  }}
                >
                  GRAND BOUNTY HIGHLIGHT
                </div>
                <div
                  className="hu-metallic-text hu-tabular"
                  style={{
                    fontSize: 'clamp(1.18rem, 1.7vw, 1.48rem)',
                    fontWeight: 900,
                    letterSpacing: '0.09em',
                  }}
                >
                  {eventConfig?.prizeHighlight || '24 HRS - 50,000/-'}
                </div>
              </div>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  display: 'grid',
                  placeItems: 'center',
                  background: 'rgba(var(--hu-accent-rgb), 0.16)',
                  border: '1px solid rgba(var(--hu-accent-rgb), 0.65)',
                  boxShadow: '0 0 18px rgba(var(--hu-accent-rgb), 0.35)',
                  flexShrink: 0,
                }}
              >
                <IconLightning size={24} color="var(--hu-crimson-bright)" />
              </div>
            </div>
          </MetallicCard>

          {/* Shared Server-Controlled Hackathon Event Timer (Read-Only Sync) */}
          {sharedTimerView && (
            <MetallicCard
              interactive
              style={{ padding: '14px 18px' }}
              headerRight={
                <StatusIndicator
                  compact
                  label={sharedTimerView.status.toUpperCase()}
                  tone={
                    sharedTimerView.status === 'running'
                      ? 'active'
                      : sharedTimerView.status === 'completed'
                      ? 'confirmed'
                      : 'pending'
                  }
                />
              }
              title="HACKATHON EVENT TIMER"
              subtitle={sharedTimerView.sublabel}
            >
              <div
                className="hu-metallic-text hu-tabular"
                style={{ fontSize: '1.15rem', fontWeight: 800, letterSpacing: '0.12em' }}
              >
                {sharedTimerView.days}D : {sharedTimerView.hours}H : {sharedTimerView.minutes}M : {sharedTimerView.seconds}S
              </div>
            </MetallicCard>
          )}
        </div>
      </div>

      {/* TELEMETRY & OPERATIONS GRID */}
      <div className="hu-telemetry-grid">
        {/* My Team Card */}
        <div className="hu-col-4">
          <MetallicCard
            title="MY TEAM"
            subtitle={team.teamCode}
            icon={<IconTeam size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('team')}>
                MANAGE
              </MetallicButton>
            }
            style={{ height: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.14em' }}>
                  TEAM NAME
                </div>
                <div
                  className="hu-metallic-text"
                  style={{ fontSize: '1.05rem', fontWeight: 800, letterSpacing: '0.1em', marginTop: '3px' }}
                >
                  {team.name}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.14em' }}>
                  DOMAIN
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#D8D2C5', marginTop: '3px' }}>
                  {team.domain}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.14em' }}>
                  PROJECT NAME
                </div>
                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--hu-crimson-bright)', marginTop: '3px' }}>
                  {team.projectName}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: '10px',
                  borderTop: '1px solid rgba(153, 150, 154, 0.16)',
                  fontSize: '0.68rem',
                  color: '#99969A',
                }}
              >
                <span>ROSTER SQUAD</span>
                <span className="hu-tabular" style={{ color: '#D8D2C5', fontWeight: 700 }}>
                  {team.members.length} / {team.maxMembers} CONFIRMED
                </span>
              </div>
              {(team.pendingJoinRequests?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('team')}
                  style={{
                    textAlign: 'left',
                    padding: '9px 11px',
                    background: 'rgba(var(--hu-accent-deep-rgb), 0.22)',
                    border: '1px solid rgba(var(--hu-accent-rgb), 0.55)',
                    color: '#FECACA',
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    cursor: 'pointer',
                  }}
                >
                  {team.pendingJoinRequests!.length} JOIN REQUEST(S) AWAITING APPROVAL →
                </button>
              )}
              {team.myPendingJoin && (
                <div
                  style={{
                    padding: '8px 10px',
                    background: 'rgba(var(--hu-panel-tint-rgb), 0.4)',
                    border: '1px solid rgba(var(--hu-accent-rgb), 0.4)',
                    fontSize: '0.64rem',
                    color: '#D8D2C5',
                    letterSpacing: '0.06em',
                  }}
                >
                  JOIN PENDING: <strong>{team.myPendingJoin.teamName}</strong> ({team.myPendingJoin.teamCode})
                </div>
              )}
            </div>
          </MetallicCard>
        </div>

        {/* My Ticket Card with Real Scannable QR Code (Gated behind payment verification) */}
        <div className="hu-col-4">
          <MetallicCard
            title="MY TICKET"
            subtitle={ticket ? ticket.ticketCode : 'PAYMENT VERIFICATION REQUIRED'}
            icon={<IconTicket size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              ticket ? (
                <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('ticket')}>
                  FULL PASS
                </MetallicButton>
              ) : (
                <StatusIndicator compact label="LOCKED" tone="pending" />
              )
            }
            style={{ height: '100%' }}
          >
            {ticket ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                <QRCodeMatrix value={ticket.qrPayload} size={116} />

                <div style={{ flex: 1, minWidth: '140px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div>
                    <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
                      PARTICIPANT ID
                    </div>
                    <div
                      className="hu-tabular"
                      style={{ fontSize: '0.9rem', fontWeight: 800, color: '#D8D2C5', marginTop: '2px' }}
                    >
                      {ticket.participantId}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.58rem', color: '#99969A', letterSpacing: '0.14em' }}>
                      STATUS
                    </div>
                    <div style={{ marginTop: '4px' }}>
                      <StatusIndicator
                        compact
                        label={ticket.registrationStatus}
                        tone={mapRegistrationTone(ticket.registrationStatus)}
                      />
                    </div>
                  </div>

                  <div style={{ fontSize: '0.62rem', color: '#99969A', letterSpacing: '0.08em' }}>
                    {ticket.seatZone}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div
                  style={{
                    padding: '12px',
                    background: 'rgba(var(--hu-panel-tint-rgb), 0.35)',
                    border: '1px solid rgba(var(--hu-accent-rgb), 0.35)',
                    fontSize: '0.72rem',
                    color: '#D8D2C5',
                    lineHeight: 1.5,
                  }}
                >
                  Digital gate pass &amp; QR code will unlock automatically once your team payment is verified.
                </div>
                <MetallicButton size="sm" onClick={() => onNavigate('payment')}>
                  VIEW PAYMENT STATUS
                </MetallicButton>
              </div>
            )}
          </MetallicCard>
        </div>

        {/* Team Members Roster Card */}
        <div className="hu-col-4">
          <MetallicCard
            title="TEAM MEMBERS"
            subtitle={`${team.members.length} ACTIVE OPERATIVES`}
            icon={<IconTeam size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <StatusIndicator compact label={`${team.members.length}/${team.maxMembers}`} tone="active" />
            }
            style={{ height: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {team.members.map((member) => (
                <div
                  key={member.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '7px 9px',
                    background: 'rgba(10, 6, 8, 0.72)',
                    border: '1px solid rgba(153, 150, 154, 0.16)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <img
                      src={member.avatarUrl}
                      alt={member.name}
                      onError={(e) => {
                        e.currentTarget.src = buildDefaultAvatarUrl(member.name, member.isLeader);
                      }}
                      className="hu-avatar-frame"
                      style={{
                        width: '36px',
                        height: '36px',
                        border: member.isLeader
                          ? '1.5px solid var(--hu-crimson-bright)'
                          : '1px solid rgba(216, 210, 197, 0.35)',
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          color: '#D8D2C5',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {member.name}
                      </div>
                      <div
                        style={{
                          fontSize: '0.58rem',
                          color: '#99969A',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {member.role}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.56rem',
                      fontWeight: 700,
                      letterSpacing: '0.1em',
                      color: member.isLeader ? 'var(--hu-crimson-bright)' : '#D8D2C5',
                      flexShrink: 0,
                    }}
                  >
                    {member.isLeader ? 'LEAD' : member.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </MetallicCard>
        </div>

        {/* Upcoming Schedule Vertical Timeline */}
        <div className="hu-col-7">
          <MetallicCard
            title="UPCOMING SCHEDULE"
            subtitle="HACKATHON MISSION TIMELINE"
            icon={<IconCalendar size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('schedule')}>
                FULL TIMELINE
              </MetallicButton>
            }
            style={{ height: '100%' }}
          >
            <div style={{ position: 'relative', paddingLeft: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Vertical Crimson Rail */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '6px',
                  top: '8px',
                  bottom: '8px',
                  width: '2px',
                  background: 'linear-gradient(180deg, var(--hu-crimson-bright) 0%, rgba(var(--hu-accent-deep-rgb), 0.25) 100%)',
                }}
              />

              {schedule.slice(0, 5).map((item) => {
                const isNext = item.progress === 'next';
                const isCompleted = item.progress === 'completed';

                return (
                  <div
                    key={item.id}
                    style={{
                      position: 'relative',
                      padding: '10px 14px',
                      background: isNext ? 'rgba(var(--hu-panel-tint-rgb), 0.5)' : 'var(--hu-well-bg)',
                      border: isNext
                        ? '1px solid rgba(var(--hu-accent-rgb), 0.65)'
                        : '1px solid rgba(153, 150, 154, 0.16)',
                    }}
                  >
                    {/* Timeline Progress Node */}
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: '-21px',
                        top: '16px',
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        background: isNext ? 'var(--hu-crimson-bright)' : isCompleted ? '#D8D2C5' : 'var(--hu-burgundy)',
                        border: '2px solid var(--hu-crimson-bright)',
                        boxShadow: isNext ? '0 0 12px var(--hu-crimson-bright)' : 'none',
                      }}
                    />

                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span
                          className="hu-tabular"
                          style={{
                            fontSize: '0.62rem',
                            fontWeight: 700,
                            letterSpacing: '0.12em',
                            color: 'var(--hu-crimson-bright)',
                          }}
                        >
                          {item.day} // {item.time}
                        </span>
                      </div>
                      <StatusIndicator
                        compact
                        label={item.progress === 'next' ? 'NEXT UP' : item.progress}
                        tone={item.progress === 'next' ? 'active' : item.progress === 'completed' ? 'confirmed' : 'pending'}
                      />
                    </div>

                    <div
                      style={{
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        color: '#D8D2C5',
                        marginTop: '5px',
                        letterSpacing: '0.05em',
                      }}
                    >
                      {item.title}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#99969A', marginTop: '3px' }}>
                      {item.venue}
                    </div>
                  </div>
                );
              })}
            </div>
          </MetallicCard>
        </div>

        {/* Organizer Announcements Feed */}
        <div className="hu-col-5">
          <MetallicCard
            title="ANNOUNCEMENTS"
            subtitle={`${unreadCount} UNREAD TRANSMISSIONS`}
            icon={<IconAnnouncements size={16} color="var(--hu-crimson-bright)" />}
            headerRight={
              <MetallicButton size="sm" variant="secondary" onClick={() => onNavigate('announcements')}>
                VIEW ALL
              </MetallicButton>
            }
            style={{ height: '100%' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
              {announcements.map((ann) => (
                <div
                  key={ann.id}
                  onClick={() => !ann.read && onMarkAnnouncementRead(ann.id)}
                  style={{
                    padding: '12px 13px',
                    background: ann.read ? 'var(--hu-well-bg)' : 'rgba(var(--hu-panel-tint-rgb), 0.45)',
                    border: ann.read
                      ? '1px solid rgba(153, 150, 154, 0.18)'
                      : '1px solid rgba(var(--hu-accent-rgb), 0.58)',
                    cursor: ann.read ? 'default' : 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.58rem',
                        fontWeight: 700,
                        letterSpacing: '0.14em',
                        color: ann.priority === 'critical' ? 'var(--hu-crimson-bright)' : '#99969A',
                      }}
                    >
                      {!ann.read && (
                        <span
                          style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            background: 'var(--hu-crimson-bright)',
                            boxShadow: '0 0 8px var(--hu-crimson-bright)',
                          }}
                        />
                      )}
                      {ann.category}
                    </span>
                    <span className="hu-tabular" style={{ fontSize: '0.58rem', color: '#99969A' }}>
                      {ann.timestamp}
                    </span>
                  </div>

                  <div
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#D8D2C5',
                      marginTop: '5px',
                      letterSpacing: '0.06em',
                    }}
                  >
                    {ann.title}
                  </div>
                  <p
                    style={{
                      margin: '5px 0 0',
                      fontSize: '0.7rem',
                      lineHeight: 1.48,
                      color: 'rgba(216, 210, 197, 0.78)',
                    }}
                  >
                    {ann.message}
                  </p>
                </div>
              ))}
            </div>
          </MetallicCard>
        </div>
      </div>
    </div>
  );
};
