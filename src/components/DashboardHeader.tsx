import React, { useEffect, useState } from 'react';
import type { Participant } from '../types/dashboard';
import { computeRegistrationCountdown } from '../utils/countdown';
import { HackUtsavLogo, IconBell, IconMenu } from './HudIcons';
import { ThemeToggleButton } from './ThemeToggleButton';

export interface DashboardHeaderProps {
  participant?: Participant;
  brandTitle?: string;
  brandSubtitle?: string;
  userName?: string;
  userRole?: string;
  userAvatarUrl?: string;
  showNotifications?: boolean;
  countdownConfig?: {
    registrationOpenISO: string;
    registrationCloseISO: string;
  };
  unreadCount: number;
  onToggleMobileMenu: () => void;
  onToggleNotifications: () => void;
  onGoProfile: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  participant,
  brandTitle = "HACKUTSAV'27",
  brandSubtitle,
  userName,
  userRole,
  userAvatarUrl,
  showNotifications = true,
  countdownConfig,
  unreadCount,
  onToggleMobileMenu,
  onToggleNotifications,
  onGoProfile,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!countdownConfig) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [countdownConfig]);

  const countdown = countdownConfig
    ? computeRegistrationCountdown(
        nowMs,
        countdownConfig.registrationOpenISO,
        countdownConfig.registrationCloseISO
      )
    : null;

  const displayName = userName ?? participant?.name ?? 'USER';
  const displayRole = userRole ?? participant?.role ?? '';
  const displayAvatar = userAvatarUrl ?? participant?.avatarUrl ?? '';
  return (
    <header
      className="hu-header-bar"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        height: 'calc(var(--hu-header-height) + env(safe-area-inset-top))',
        paddingTop: 'env(safe-area-inset-top)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px',
        paddingLeft: '16px',
        paddingRight: '16px',
        background: 'linear-gradient(180deg, rgba(14, 4, 7, 0.94) 0%, rgba(5, 5, 6, 0.88) 100%)',
        borderBottom: '1px solid rgba(181, 18, 42, 0.42)',
        backdropFilter: 'blur(10px)',
        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.75)',
      }}
    >
      {/* Left: Mobile Drawer Button + Brand */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: '1 1 auto', minWidth: 0, overflow: 'hidden' }}>
        <button
          type="button"
          className="hu-mobile-menu-btn"
          onClick={onToggleMobileMenu}
          aria-label="Open navigation menu"
          style={{
            background: 'rgba(48, 0, 9, 0.65)',
            border: '1px solid rgba(181, 18, 42, 0.5)',
            color: '#D8D2C5',
            width: '38px',
            height: '38px',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <IconMenu size={19} />
        </button>

        <div className="hu-header-brand-wrap" style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <HackUtsavLogo size={36} />
          <div style={{ minWidth: 0 }}>
            <div
              className="hu-metallic-text hu-header-brand-title"
              style={{
                fontSize: 'clamp(0.84rem, 1.5vw, 1.12rem)',
                fontWeight: 800,
                letterSpacing: '0.14em',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {brandTitle}
            </div>
            {brandSubtitle && (
              <div
                className="hu-header-brand-sub"
                style={{
                  fontSize: '0.54rem',
                  fontWeight: 600,
                  letterSpacing: '0.18em',
                  color: 'var(--hu-crimson)',
                  marginTop: '2px',
                  whiteSpace: 'nowrap',
                }}
              >
                {brandSubtitle}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right: Theme Toggle + Notification Bell + User Identity */}
      <div className="hu-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
        <ThemeToggleButton compact />

        {showNotifications && (
          <button
            type="button"
            className="hu-header-action"
            onClick={onToggleNotifications}
            aria-label={`Notifications (${unreadCount} unread)`}
            style={{
              position: 'relative',
              width: '40px',
              height: '40px',
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(20, 5, 9, 0.82)',
              border: '1px solid rgba(181, 18, 42, 0.5)',
              color: '#D8D2C5',
              cursor: 'pointer',
              clipPath: 'polygon(0 6px, 6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)',
              transition: 'border-color 180ms ease, box-shadow 180ms ease',
            }}
          >
            <IconBell size={18} />
            {unreadCount > 0 && (
              <span
                className="hu-tabular hu-badge-accent"
                style={{
                  position: 'absolute',
                  top: '4px',
                  right: '4px',
                  minWidth: '16px',
                  height: '16px',
                  padding: '0 4px',
                  background: 'var(--hu-crimson-bright)',
                  color: '#FFFFFF',
                  fontSize: '0.56rem',
                  fontWeight: 800,
                  display: 'grid',
                  placeItems: 'center',
                  boxShadow: '0 0 10px rgba(var(--hu-accent-rgb), 0.75)',
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          className="hu-header-action"
          onClick={onGoProfile}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '5px 10px 5px 6px',
            background: 'rgba(18, 5, 8, 0.78)',
            border: '1px solid rgba(216, 210, 197, 0.2)',
            cursor: 'pointer',
            clipPath: 'polygon(0 6px, 6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%)',
            textAlign: 'left',
          }}
        >
          <img
            src={displayAvatar}
            alt={displayName}
            className="hu-header-avatar"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              objectFit: 'cover',
              border: '1px solid rgba(181, 18, 42, 0.72)',
              flexShrink: 0,
            }}
          />
          <div className="hu-header-user-meta" style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                letterSpacing: '0.1em',
                color: '#D8D2C5',
                whiteSpace: 'nowrap',
              }}
            >
              {displayName}
            </div>
            <div
              className="hu-header-action-sub"
              style={{
                fontSize: '0.56rem',
                fontWeight: 500,
                letterSpacing: '0.12em',
                color: '#99969A',
                marginTop: '2px',
                maxWidth: '190px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {displayRole}
            </div>
          </div>
        </button>

        {countdown && (
          <div
            className="hu-header-countdown"
            aria-label={`${countdown.headline}: ${countdown.days} days ${countdown.hours} hours ${countdown.minutes} minutes ${countdown.seconds} seconds`}
          >
            <span className="hu-header-countdown__label">{countdown.headline}</span>
            <span className="hu-header-countdown__digits hu-metallic-text hu-tabular">
              {countdown.isClosed
                ? 'CLOSED'
                : `${countdown.days}D : ${countdown.hours}H : ${countdown.minutes}M : ${countdown.seconds}S`}
            </span>
          </div>
        )}
      </div>
    </header>
  );
};
