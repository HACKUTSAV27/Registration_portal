import React from 'react';

export type IndicatorTone = 'confirmed' | 'pending' | 'rejected' | 'active';

export interface StatusIndicatorProps {
  label: string;
  tone: IndicatorTone;
  compact?: boolean;
}

const TONE_MAP: Record<
  IndicatorTone,
  { dot: string; text: string; bg: string; border: string }
> = {
  confirmed: {
    dot: '#4ADE80',
    text: '#D8D2C5',
    bg: 'rgba(216, 210, 197, 0.08)',
    border: 'rgba(216, 210, 197, 0.36)',
  },
  active: {
    dot: 'var(--hu-crimson-bright)',
    text: '#F3EFE8',
    bg: 'rgba(var(--hu-accent-deep-rgb), 0.22)',
    border: 'rgba(var(--hu-accent-rgb), 0.58)',
  },
  pending: {
    dot: '#E5A93C',
    text: '#F3EFE8',
    bg: 'rgba(229, 169, 60, 0.12)',
    border: 'rgba(229, 169, 60, 0.45)',
  },
  rejected: {
    dot: '#E11D38',
    text: '#FCA5A5',
    bg: 'rgba(225, 29, 56, 0.16)',
    border: 'rgba(225, 29, 56, 0.62)',
  },
};

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  label,
  tone,
  compact = false,
}) => {
  const palette = TONE_MAP[tone];

  return (
    <span
      className={`hu-status-pill hu-status-pill--${tone}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '7px',
        padding: compact ? '3px 9px' : '5px 12px',
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.text,
        fontSize: compact ? '0.62rem' : '0.68rem',
        fontWeight: 700,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        clipPath: 'polygon(0 4px, 4px 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) 100%, 0 100%)',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: compact ? '6px' : '7px',
          height: compact ? '6px' : '7px',
          borderRadius: '50%',
          backgroundColor: palette.dot,
          boxShadow: `0 0 8px ${palette.dot}`,
          animation: 'huPulseDot 2s ease-in-out infinite',
          flexShrink: 0,
        }}
      />
      <span>{label}</span>
    </span>
  );
};
