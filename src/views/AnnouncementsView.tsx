import React from 'react';
import type { Announcement } from '../types/dashboard';
import { IconAnnouncements } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';

export interface AnnouncementsViewProps {
  announcements: Announcement[];
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  announcements,
  onMarkRead,
  onMarkAllRead,
}) => {
  const unread = announcements.filter((a) => !a.read).length;

  return (
    <MetallicCard
      featured
      title="ORGANIZER ANNOUNCEMENTS"
      subtitle={`${unread} UNREAD BROADCASTS`}
      icon={<IconAnnouncements size={17} color="var(--hu-crimson-bright)" />}
      headerRight={
        unread > 0 ? (
          <MetallicButton size="sm" onClick={onMarkAllRead}>
            MARK ALL READ
          </MetallicButton>
        ) : (
          <StatusIndicator label="ALL CAUGHT UP" tone="confirmed" />
        )
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {announcements.map((ann) => (
          <div
            key={ann.id}
            style={{
              padding: '16px 18px',
              background: ann.read ? 'rgba(9, 6, 8, 0.7)' : 'rgba(var(--hu-panel-tint-rgb), 0.48)',
              border: ann.read
                ? '1px solid rgba(153, 150, 154, 0.2)'
                : '1px solid rgba(var(--hu-accent-rgb), 0.65)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <StatusIndicator
                  compact
                  label={ann.category}
                  tone={ann.priority === 'critical' ? 'active' : ann.priority === 'update' ? 'pending' : 'confirmed'}
                />
                <span style={{ fontSize: '0.62rem', color: '#99969A' }}>BY {ann.author}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="hu-tabular" style={{ fontSize: '0.62rem', color: '#99969A' }}>
                  {ann.timestamp}
                </span>
                {!ann.read && (
                  <MetallicButton size="sm" variant="secondary" onClick={() => onMarkRead(ann.id)}>
                    ACKNOWLEDGE
                  </MetallicButton>
                )}
              </div>
            </div>

            <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#D8D2C5', marginTop: '10px' }}>
              {ann.title}
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '0.76rem', color: 'rgba(216,210,197,0.84)', lineHeight: 1.55 }}>
              {ann.message}
            </p>
          </div>
        ))}
      </div>
    </MetallicCard>
  );
};
