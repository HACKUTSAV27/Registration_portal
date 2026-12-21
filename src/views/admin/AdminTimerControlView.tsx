import React, { useEffect, useState } from 'react';
import { AnimatedMotionCircle } from '../../components/AnimatedMotionCircle';
import { IconTimer } from '../../components/HudIcons';
import { MetallicButton } from '../../components/MetallicButton';
import { MetallicCard } from '../../components/MetallicCard';
import { StatusIndicator } from '../../components/StatusIndicator';
import type { SharedEventTimer } from '../../types/dashboard';
import { computeLiveEventTimerDisplay } from '../../utils/countdown';

export interface AdminTimerControlViewProps {
  eventTimer: SharedEventTimer;
  clockSkewMs: number;
  onStart: () => Promise<void>;
  onStop: () => Promise<void>;
  onResume: () => Promise<void>;
  onReset: () => Promise<void>;
  onSetDuration: (payload: { hours: number; minutes: number }) => Promise<void>;
}

export const AdminTimerControlView: React.FC<AdminTimerControlViewProps> = ({
  eventTimer,
  clockSkewMs,
  onStart,
  onStop,
  onResume,
  onReset,
  onSetDuration,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [hours, setHours] = useState<number>(Math.floor(eventTimer.durationSeconds / 3600));
  const [minutes, setMinutes] = useState<number>(Math.floor((eventTimer.durationSeconds % 3600) / 60));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | 'reset' | 'duration'>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const live = computeLiveEventTimerDisplay(eventTimer, nowMs, clockSkewMs);

  const runAction = async (fn: () => Promise<void>, successLabel: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback(successLabel);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div className="hu-hero-grid">
        {/* Control Panel */}
        <MetallicCard
          featured
          title="CENTRAL EVENT TIMER CONTROL"
          subtitle="BROADCASTS LIVE TO PARTICIPANT, HACKCREW & ADMIN"
          icon={<IconTimer size={17} color="var(--hu-crimson-bright)" />}
          headerRight={
            <StatusIndicator
              label={live.status.toUpperCase()}
              tone={live.status === 'running' ? 'active' : live.status === 'completed' ? 'confirmed' : 'pending'}
            />
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <div style={{ fontSize: '0.6rem', color: '#99969A', letterSpacing: '0.14em' }}>REMAINING TIME</div>
              <div className="hu-metallic-text hu-tabular" style={{ fontSize: '1.6rem', fontWeight: 900, marginTop: '4px' }}>
                {live.days}D : {live.hours}H : {live.minutes}M : {live.seconds}S
              </div>
              <div style={{ fontSize: '0.64rem', color: '#99969A', marginTop: '4px' }}>
                CONFIGURED: {(eventTimer.durationSeconds / 3600).toFixed(2)} HOURS ({live.totalHoursFormatted})
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <MetallicButton
                disabled={busy || live.status === 'running'}
                onClick={() => void runAction(onStart, 'SHARED EVENT TIMER STARTED')}
              >
                START
              </MetallicButton>
              <MetallicButton
                variant="secondary"
                disabled={busy || live.status !== 'running'}
                onClick={() => void runAction(onStop, 'SHARED EVENT TIMER PAUSED')}
              >
                STOP
              </MetallicButton>
              <MetallicButton
                variant="secondary"
                disabled={busy || live.status !== 'paused'}
                onClick={() => void runAction(onResume, 'SHARED EVENT TIMER RESUMED')}
              >
                RESUME
              </MetallicButton>
              <MetallicButton
                variant="ghost"
                disabled={busy}
                onClick={() => setConfirmAction('reset')}
              >
                RESET
              </MetallicButton>
            </div>

            {confirmAction === 'reset' && (
              <div style={{ padding: '12px', background: 'rgba(var(--hu-panel-tint-rgb),0.7)', border: '1px solid var(--hu-crimson-bright)' }}>
                <div style={{ fontSize: '0.68rem', color: '#F3EFE8', fontWeight: 700, marginBottom: '8px' }}>
                  CONFIRM TIMER RESET TO {(eventTimer.durationSeconds / 3600).toFixed(1)} HOURS?
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <MetallicButton size="sm" onClick={() => void runAction(onReset, 'TIMER RESET COMPLETE')} disabled={busy}>
                    CONFIRM RESET
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setConfirmAction(null)}>
                    CANCEL
                  </MetallicButton>
                </div>
              </div>
            )}

            <div style={{ fontSize: '0.64rem', color: '#99969A', lineHeight: 1.6, borderTop: '1px solid rgba(153,150,154,0.16)', paddingTop: '10px' }}>
              <div>START TIME: <strong style={{ color: '#D8D2C5' }}>{eventTimer.startedAt ? new Date(eventTimer.startedAt).toLocaleString() : 'NOT STARTED'}</strong></div>
              <div>LAST UPDATED: <strong style={{ color: '#D8D2C5' }}>{new Date(eventTimer.lastUpdatedAt).toLocaleString()}</strong></div>
              <div>LAST ACTION BY: <strong style={{ color: 'var(--hu-crimson-bright)' }}>{eventTimer.updatedBy}</strong></div>
            </div>

            {feedback && (
              <div style={{ fontSize: '0.68rem', color: '#D8D2C5', letterSpacing: '0.1em' }}>{feedback}</div>
            )}
          </div>
        </MetallicCard>

        {/* Center Wheel */}
        <div className="hu-hero-center hu-countdown-stage">
          <AnimatedMotionCircle
            mode="eventTimer"
            eventTimer={eventTimer}
            clockSkewMs={clockSkewMs}
            headingText="EVENT TIMER"
          />
        </div>

        {/* Duration Configurator */}
        <MetallicCard title="CHANGE DURATION" subtitle="PRESETS OR CUSTOM DURATION">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {[12, 24, 36, 45].map((preset) => (
                <MetallicButton
                  key={preset}
                  size="sm"
                  variant={hours === preset && minutes === 0 ? 'primary' : 'secondary'}
                  onClick={() => {
                    setHours(preset);
                    setMinutes(0);
                  }}
                >
                  {preset} HRS
                </MetallicButton>
              ))}
            </div>

            <div className="hu-two-col" style={{ gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>
                  HOURS
                </label>
                <input
                  type="number"
                  min={0}
                  max={360}
                  className="hu-input"
                  value={hours}
                  onChange={(e) => setHours(Math.max(0, Number(e.target.value)))}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.6rem', color: '#99969A', marginBottom: '4px' }}>
                  MINUTES
                </label>
                <input
                  type="number"
                  min={0}
                  max={59}
                  className="hu-input"
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(0, Math.min(59, Number(e.target.value))))}
                />
              </div>
            </div>

            {confirmAction === 'duration' ? (
              <div style={{ padding: '12px', background: 'rgba(var(--hu-panel-tint-rgb),0.7)', border: '1px solid var(--hu-crimson-bright)' }}>
                <div style={{ fontSize: '0.66rem', color: '#F3EFE8', fontWeight: 700, marginBottom: '8px' }}>
                  APPLY {hours}H {minutes}M DURATION & RESET TIMER?
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <MetallicButton
                    size="sm"
                    onClick={() => void runAction(() => onSetDuration({ hours, minutes }), 'DURATION UPDATED')}
                    disabled={busy}
                  >
                    CONFIRM CHANGE
                  </MetallicButton>
                  <MetallicButton size="sm" variant="ghost" onClick={() => setConfirmAction(null)}>
                    CANCEL
                  </MetallicButton>
                </div>
              </div>
            ) : (
              <MetallicButton
                variant="secondary"
                disabled={busy || (hours === 0 && minutes === 0)}
                onClick={() => setConfirmAction('duration')}
              >
                APPLY CUSTOM DURATION
              </MetallicButton>
            )}
          </div>
        </MetallicCard>
      </div>

      {/* Timer Audit History */}
      <MetallicCard title="TIMER AUDIT LOG" subtitle="SERVER-AUTHORITATIVE ACTION HISTORY">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {eventTimer.auditLog.map((entry) => (
            <div
              key={entry.id}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '10px 12px',
                background: 'var(--hu-well-bg)',
                border: '1px solid rgba(153,150,154,0.16)',
                fontSize: '0.7rem',
              }}
            >
              <div>
                <strong style={{ color: 'var(--hu-crimson-bright)' }}>{entry.action.toUpperCase()}</strong>
                <span style={{ color: '#D8D2C5', marginLeft: '10px' }}>{entry.detail}</span>
              </div>
              <div className="hu-tabular" style={{ fontSize: '0.62rem', color: '#99969A' }}>
                BY {entry.adminUsername} · {new Date(entry.timestamp).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </MetallicCard>
    </div>
  );
};
