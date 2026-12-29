export const MIN_TEAM_MEMBERS = 1;
export const MAX_TEAM_MEMBERS = 4;
export const SOLO_FEE = 1000;
export const FEE_PER_MEMBER = 500;
export const FULL_TEAM_DISCOUNT_FEE = 1600;

/**
 * Authoritative dynamic team registration fee (INR):
 * - 1 member (Solo): ₹1,000 (₹1,000 / head)
 * - 2 members (Duo): ₹1,000 (₹500 / head — bring a partner FREE vs Solo!)
 * - 3 members (Trio): ₹1,500 (₹500 / head)
 * - 4 members (Full Squad): ₹1,600 (₹400 / head — just +₹100 more than Trio!)
 */
export function calculateTeamFee(memberCount: number): number {
  const clamped = Math.min(
    MAX_TEAM_MEMBERS,
    Math.max(MIN_TEAM_MEMBERS, Math.floor(Number.isFinite(memberCount) ? memberCount : 1))
  );
  if (clamped === 1) return SOLO_FEE;
  if (clamped === MAX_TEAM_MEMBERS) return FULL_TEAM_DISCOUNT_FEE;
  return clamped * FEE_PER_MEMBER;
}

export function getTeamFeeBreakdown(memberCount: number): {
  memberCount: number;
  soloFee: number;
  perMemberFee: number;
  perHeadAmount: number;
  baseAmount: number;
  discountAmount: number;
  savingsVsSolo: number;
  discountPercentVsSolo: number;
  totalAmount: number;
  isFullTeamDiscount: boolean;
  isFreePartner: boolean;
  summaryText: string;
  headlineBadge: string;
} {
  const count = Math.min(
    MAX_TEAM_MEMBERS,
    Math.max(MIN_TEAM_MEMBERS, Math.floor(Number.isFinite(memberCount) ? memberCount : 1))
  );
  const totalAmount = calculateTeamFee(count);
  const perHeadAmount = Math.round(totalAmount / count);
  const baseAmount = count === 1 ? SOLO_FEE : count * FEE_PER_MEMBER;
  const discountAmount = Math.max(0, baseAmount - totalAmount);
  const savingsVsSolo = Math.max(0, count * SOLO_FEE - totalAmount);
  const discountPercentVsSolo = Math.round(((SOLO_FEE - perHeadAmount) / SOLO_FEE) * 100);
  const isFullTeamDiscount = count === MAX_TEAM_MEMBERS;
  const isFreePartner = count === 2;

  let summaryText = '';
  let headlineBadge = 'STANDARD SOLO';

  if (count === 1) {
    summaryText = 'Solo: ₹1,000 (same total price as a Duo of 2 — add 1 member FREE!)';
    headlineBadge = 'ADD 1 FREE → DUO';
  } else if (count === 2) {
    summaryText = 'Duo: ₹1,000 total (₹500/head — 2nd member joins FREE vs Solo!)';
    headlineBadge = '+1 MEMBER FREE';
  } else if (count === 3) {
    summaryText = 'Trio: ₹1,500 total (₹500/head — add 4th member for just +₹100!)';
    headlineBadge = '+₹100 → 4TH MEMBER';
  } else {
    summaryText = 'Full Squad: ₹1,600 total (₹400/head — 60% off solo rate, save ₹400!)';
    headlineBadge = 'BEST VALUE · 60% OFF/HEAD';
  }

  return {
    memberCount: count,
    soloFee: SOLO_FEE,
    perMemberFee: FEE_PER_MEMBER,
    perHeadAmount,
    baseAmount,
    discountAmount,
    savingsVsSolo,
    discountPercentVsSolo,
    totalAmount,
    isFullTeamDiscount,
    isFreePartner,
    summaryText,
    headlineBadge,
  };
}
