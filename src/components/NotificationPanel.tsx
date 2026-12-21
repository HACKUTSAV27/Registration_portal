import React from 'react';
import { useTheme } from '../context/ThemeContext';
import type { Announcement } from '../types/dashboard';
import { IconClose, IconAnnouncements } from './HudIcons';
import { MetallicButton } from './MetallicButton';

export interface NotificationPanelProps {
  open: boolean;
  announcements: Announcement[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onViewAll: () => void;
}

export const NotificationPanel: React.FC<NotificationPanelProps> = ({
  open,
  announcements,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onViewAll,
}) => {
  const { isLight } = useTheme();
  if (!open) return null;
  const accent = isLight ? '#C8102E' : '#E11D38';

  const unreadCount = announcements.filter((a) => !a.read).length;

  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className="hu-notif-panel"
      style={{
        position: 'fixed',
        top: '76px',
        right: '16px',
        width: 'min(calc(100vw - 32px), 390px)',
        maxHeight: 'calc(100vh - 96px)',
        zIndex: 60,
        display: 'flex',
        flexDirection: 'column',
        background: 'linear-gradient(160deg, rgba(24, 5, 10, 0.96) 0%, rgba(5, 5, 6, 0.98) 100%)',
        border: '1px solid rgba(181, 18, 42, 0.65)',
        boxShadow: '0 24px 56px rgba(0, 0, 0, 0.92), 0 0 32px rgba(181, 18, 42, 0.35)',
        clipPath: 'polygon(0 12px, 12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 16px',
          borderBottom: '1px solid rgba(181, 18, 42, 0.3)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <IconAnnouncements size={17} color={accent} />
          <span style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.14em', color: 'var(--hu-cream-silver)' }}>
            COMMAND ALERTS ({unreadCount})
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              style={{
                background: 'transparent',
                border: 'none',
                color: accent,
                fontSize: '0.62rem',
                fontWeight: 600,
                letterSpacing: '0.1em',
                cursor: 'pointer',
              }}
            >
              MARK ALL READ
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            style={{
              background: 'rgba(181, 18, 42, 0.14)',
              border: '1px solid rgba(181, 18, 42, 0.4)',
              color: '#D8D2C5',
              width: '28px',
              height: '28px',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <IconClose size={14} />
          </button>
        </div>
      </div>

      <div style={{ overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {announcements.map((item) => (
          <div
            key={item.id}
            onClick={() => !item.read && onMarkRead(item.id)}
            style={{
              padding: '12px',
              background: item.read
                ? isLight
                  ? 'rgba(246, 241, 234, 0.88)'
                  : 'rgba(10, 7, 9, 0.7)'
                : isLight
                ? 'rgba(181, 18, 42, 0.08)'
                : 'rgba(48, 0, 9, 0.45)',
              border: item.read
                ? '1px solid rgba(153, 150, 154, 0.24)'
                : isLight
                ? '1px solid rgba(181, 18, 42, 0.45)'
                : '1px solid rgba(225, 29, 56, 0.55)',
              cursor: item.read ? 'default' : 'pointer',
              transition: 'border-color 180ms ease, background 180ms ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  fontSize: '0.6rem',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  color: item.priority === 'critical' ? accent : '#99969A',
                }}
              >
                {item.category}
              </span>
              <span style={{ fontSize: '0.58rem', color: '#99969A' }}>{item.timestamp}</span>
            </div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                color: 'var(--hu-cream-silver)',
                marginTop: '5px',
                letterSpacing: '0.06em',
              }}
            >
              {!item.read && (
                <span
                  style={{
                    display: 'inline-block',
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: accent,
                    marginRight: '7px',
                    boxShadow: `0 0 8px ${accent}`,
                  }}
                />
              )}
              {item.title}
            </div>
            <p
              style={{
                margin: '6px 0 0',
                fontSize: '0.68rem',
                lineHeight: 1.45,
                color: isLight ? '#4E484E' : 'rgba(216, 210, 197, 0.78)',
              }}
            >
              {item.message}
            </p>
          </div>
        ))}
      </div>

      <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(181, 18, 42, 0.3)' }}>
        <MetallicButton
          variant="secondary"
          size="sm"
          style={{ width: '100%' }}
          onClick={() => {
            onClose();
            onViewAll();
          }}
        >
          OPEN ANNOUNCEMENTS FEED
        </MetallicButton>
      </div>
    </div>
  );
};
