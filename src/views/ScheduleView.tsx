import React, { useState } from 'react';
import type { ScheduleItem } from '../types/dashboard';
import { IconCalendar } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import { StatusIndicator } from '../components/StatusIndicator';

export interface ScheduleViewProps {
  schedule: ScheduleItem[];
  onToggleBookmark: (id: string) => Promise<void>;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({ schedule, onToggleBookmark }) => {
  const [dayFilter, setDayFilter] = useState<'ALL' | 'DAY 01' | 'DAY 02'>('ALL');
  const filtered = dayFilter === 'ALL' ? schedule : schedule.filter((s) => s.day === dayFilter);

  return (
    <MetallicCard
      featured
      title="EVENT SCHEDULE"
      subtitle="24-HOUR HACKATHON MISSION TIMELINE // 19–20 FEBRUARY 2027"
      icon={<IconCalendar size={17} color="var(--hu-crimson-bright)" />}
      headerRight={
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {(['ALL', 'DAY 01', 'DAY 02'] as const).map((tab) => (
            <MetallicButton
              key={tab}
              size="sm"
              variant={dayFilter === tab ? 'primary' : 'ghost'}
              onClick={() => setDayFilter(tab)}
            >
              {tab}
            </MetallicButton>
          ))}
        </div>
      }
    >
      <div style={{ position: 'relative', paddingLeft: '26px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '8px',
            top: '8px',
            bottom: '8px',
            width: '2px',
            background: 'linear-gradient(180deg, var(--hu-crimson-bright) 0%, rgba(var(--hu-accent-deep-rgb), 0.2) 100%)',
          }}
        />

        {filtered.map((item) => (
          <div
            key={item.id}
            style={{
              position: 'relative',
              padding: '15px 18px',
              background: item.progress === 'next' ? 'rgba(var(--hu-panel-tint-rgb), 0.5)' : 'rgba(9, 6, 8, 0.72)',
              border:
                item.progress === 'next'
                  ? '1px solid rgba(var(--hu-accent-rgb), 0.65)'
                  : '1px solid rgba(153, 150, 154, 0.2)',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: '-23px',
                top: '20px',
                width: '11px',
                height: '11px',
                borderRadius: '50%',
                background: item.progress === 'next' ? 'var(--hu-crimson-bright)' : 'var(--hu-burgundy)',
                border: '2px solid var(--hu-crimson-bright)',
                boxShadow: item.progress === 'next' ? '0 0 12px var(--hu-crimson-bright)' : 'none',
              }}
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span className="hu-tabular" style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--hu-crimson-bright)', letterSpacing: '0.12em' }}>
                  {item.day} // {item.dateLabel} // {item.time}
                </span>
                <span
                  style={{
                    fontSize: '0.58rem',
                    padding: '2px 8px',
                    background: 'rgba(216, 210, 197, 0.08)',
                    border: '1px solid rgba(216, 210, 197, 0.24)',
                    color: '#D8D2C5',
                  }}
                >
                  {item.category}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <StatusIndicator
                  compact
                  label={item.progress === 'next' ? 'NEXT UP' : item.progress}
                  tone={item.progress === 'next' ? 'active' : 'pending'}
                />
                <MetallicButton
                  size="sm"
                  variant={item.bookmarked ? 'primary' : 'ghost'}
                  onClick={() => onToggleBookmark(item.id)}
                >
                  {item.bookmarked ? 'PINNED' : 'PIN'}
                </MetallicButton>
              </div>
            </div>

            <div style={{ fontSize: '0.94rem', fontWeight: 700, color: '#D8D2C5', marginTop: '8px' }}>
              {item.title}
            </div>
            <p style={{ margin: '5px 0 6px', fontSize: '0.74rem', color: 'rgba(216,210,197,0.8)', lineHeight: 1.5 }}>
              {item.description}
            </p>
            <div style={{ fontSize: '0.64rem', color: '#99969A', letterSpacing: '0.1em' }}>
              SECTOR / VENUE: <strong style={{ color: '#D8D2C5' }}>{item.venue}</strong>
            </div>
          </div>
        ))}
      </div>
    </MetallicCard>
  );
};
