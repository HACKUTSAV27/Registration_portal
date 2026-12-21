import React from 'react';
import {
  FEE_PER_MEMBER,
  FULL_TEAM_DISCOUNT_FEE,
  getTeamFeeBreakdown,
  MAX_TEAM_MEMBERS,
} from '../utils/teamPricing';

export interface SquadOfferMeterProps {
  memberCount: number;
  style?: React.CSSProperties;
}

/**
 * 4-Slot Squad Offer Progress Meter
 * Motivates 1–3 member teams to invite a 4th member for the ₹1,600 bundle (₹400 saved),
 * and celebrates unlocked savings once all 4 slots are filled.
 */
export const SquadOfferMeter: React.FC<SquadOfferMeterProps> = ({ memberCount, style }) => {
  const breakdown = getTeamFeeBreakdown(memberCount);
  const remaining = Math.max(0, MAX_TEAM_MEMBERS - breakdown.memberCount);
  const unlocked = breakdown.isFullTeamDiscount;
  const perHead = Math.round(breakdown.totalAmount / breakdown.memberCount);

  return (
    <div
      style={{
        padding: '14px 16px',
        background: unlocked ? 'rgba(74, 222, 128, 0.08)' : 'var(--hu-panel-active-bg)',
        border: unlocked
          ? '1px solid var(--hu-status-confirmed-border)'
          : '1px solid rgba(var(--hu-accent-rgb), 0.4)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        ...style,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.62rem',
            fontWeight: 800,
            letterSpacing: '0.14em',
            color: unlocked ? 'var(--hu-status-confirmed)' : 'var(--hu-crimson-bright)',
            textTransform: 'uppercase',
          }}
        >
          <span>{unlocked ? '✦ FULL-SQUAD OFFER UNLOCKED' : '◆ SQUAD BUNDLE OFFER'}</span>
        </div>

        <div
          className="hu-tabular"
          style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: '8px',
            fontSize: '0.78rem',
            fontWeight: 800,
          }}
        >
          {unlocked && (
            <span
              style={{
                fontSize: '0.68rem',
                color: 'var(--hu-muted-silver)',
                textDecoration: 'line-through',
              }}
            >
              ₹{MAX_TEAM_MEMBERS * FEE_PER_MEMBER}
            </span>
          )}
          <span style={{ color: 'var(--hu-silver-highlight)' }}>
            ₹{breakdown.totalAmount}
          </span>
          <span style={{ fontSize: '0.6rem', color: 'var(--hu-muted-silver)', fontWeight: 600 }}>
            (₹{perHead}/HEAD)
          </span>
        </div>
      </div>

      {/* 4-Slot Progress Segments */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '6px',
        }}
        aria-label={`${breakdown.memberCount} of ${MAX_TEAM_MEMBERS} squad slots filled`}
      >
        {[1, 2, 3, 4].map((slot) => {
          const filled = slot <= breakdown.memberCount;
          return (
            <div
              key={slot}
              style={{
                height: '8px',
                background: filled
                  ? unlocked
                    ? 'var(--hu-status-confirmed)'
                    : 'linear-gradient(90deg, var(--hu-crimson) 0%, var(--hu-crimson-bright) 100%)'
                  : 'var(--hu-well-bg)',
                border: filled
                  ? 'none'
                  : '1px dashed rgba(var(--hu-accent-rgb), 0.42)',
                boxShadow: filled
                  ? unlocked
                    ? '0 0 10px rgba(74, 222, 128, 0.35)'
                    : '0 0 10px rgba(var(--hu-accent-rgb), 0.35)'
                  : 'none',
                transition: 'all 220ms ease',
              }}
            />
          );
        })}
      </div>

      <div
        style={{
          fontSize: '0.68rem',
          lineHeight: 1.5,
          color: 'var(--hu-cream-silver)',
        }}
      >
        {unlocked ? (
          <>
            You saved <strong style={{ color: 'var(--hu-status-confirmed)' }}>₹{breakdown.discountAmount}</strong> with a full team of 4 — pay just <strong>₹{FULL_TEAM_DISCOUNT_FEE} total</strong> (₹400 per member).
          </>
        ) : (
          <>
            Add <strong>{remaining} more {remaining === 1 ? 'member' : 'members'}</strong> to unlock the{' '}
            <strong style={{ color: 'var(--hu-crimson-bright)' }}>₹{FULL_TEAM_DISCOUNT_FEE} Full-Team Bundle</strong>{' '}
            (save <strong>₹400</strong> — drops from ₹500 to <strong>₹400/member</strong>).
          </>
        )}
      </div>
    </div>
  );
};
