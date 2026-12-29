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
 * Highlights the new pricing ladder:
 * - 1 (Solo): ₹1,000 -> add a 2nd member for ₹0 extra!
 * - 2 (Duo): ₹1,000 (2-for-1 partner deal active!)
 * - 3 (Trio): ₹1,500 -> add a 4th member for just +₹100!
 * - 4 (Full Squad): ₹1,600 (₹400/head, 60% off solo rate!)
 */
export const SquadOfferMeter: React.FC<SquadOfferMeterProps> = ({ memberCount, style }) => {
  const breakdown = getTeamFeeBreakdown(memberCount);
  const unlocked = breakdown.isFullTeamDiscount;
  const accentLabel =
    breakdown.memberCount === 4
      ? '✦ FULL-SQUAD OFFER UNLOCKED'
      : breakdown.memberCount === 3
      ? '◆ JUST +₹100 FOR 4TH MEMBER'
      : breakdown.memberCount === 2
      ? '◆ 2-FOR-1 PARTNER DEAL ACTIVE'
      : '◆ BRING A PARTNER FOR ₹0 EXTRA';

  return (
    <div
      style={{
        padding: '14px 16px',
        background: unlocked ? 'rgba(74, 222, 128, 0.08)' : 'var(--hu-panel-active-bg)',
        border: unlocked
          ? '1px solid var(--hu-status-confirmed-border)'
          : '1px solid rgba(var(--hu-accent-rgb), 0.42)',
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
          <span>{accentLabel}</span>
        </div>

        <div
          className="hu-tabular"
          style={{
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: '8px',
            fontSize: '0.82rem',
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
            (₹{breakdown.perHeadAmount}/HEAD)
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
                border: filled ? 'none' : '1px dashed rgba(var(--hu-accent-rgb), 0.42)',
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
          fontSize: '0.69rem',
          lineHeight: 1.5,
          color: 'var(--hu-cream-silver)',
        }}
      >
        {breakdown.memberCount === 1 && (
          <>
            Solo is <strong>₹1,000</strong> — add a <strong>2nd teammate for ₹0 extra</strong> (drops to{' '}
            <strong>₹500/head</strong>), or build a squad of 4 for just{' '}
            <strong style={{ color: 'var(--hu-crimson-bright)' }}>₹400/head</strong>.
          </>
        )}
        {breakdown.memberCount === 2 && (
          <>
            Your 2nd member joined <strong style={{ color: 'var(--hu-crimson-bright)' }}>FREE vs Solo</strong>{' '}
            (<strong>₹500/head</strong>). Add 2 more to unlock the{' '}
            <strong>₹{FULL_TEAM_DISCOUNT_FEE} Full-Squad Bundle</strong> (<strong>₹400/head</strong>).
          </>
        )}
        {breakdown.memberCount === 3 && (
          <>
            Add a <strong>4th member for just +₹100 more</strong> (₹1,500 →{' '}
            <strong style={{ color: 'var(--hu-crimson-bright)' }}>₹{FULL_TEAM_DISCOUNT_FEE}</strong>) and cut
            everyone&apos;s share down to <strong>₹400/head</strong>!
          </>
        )}
        {breakdown.memberCount === 4 && (
          <>
            You&apos;re paying <strong style={{ color: 'var(--hu-status-confirmed)' }}>₹400/head</strong>{' '}
            (<strong>{breakdown.discountPercentVsSolo}% less</strong> than Solo) — saved{' '}
            <strong style={{ color: 'var(--hu-status-confirmed)' }}>₹{breakdown.discountAmount}</strong> off
            standard team pricing!
          </>
        )}
      </div>
    </div>
  );
};
