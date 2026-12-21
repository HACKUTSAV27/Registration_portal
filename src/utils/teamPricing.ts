export const MIN_TEAM_MEMBERS = 1;
export const MAX_TEAM_MEMBERS = 4;
export const FEE_PER_MEMBER = 500;
export const FULL_TEAM_DISCOUNT_FEE = 1600;

/**
 * Authoritative dynamic team registration fee (INR):
 * - 1 member: ₹500
 * - 2 members: ₹1,000
 * - 3 members: ₹1,500
 * - 4 members: ₹1,600 (discounted bundle rate for a full team)
 */
export function calculateTeamFee(memberCount: number): number {
  const clamped = Math.min(
    MAX_TEAM_MEMBERS,
    Math.max(MIN_TEAM_MEMBERS, Math.floor(Number.isFinite(memberCount) ? memberCount : 1))
  );
  return clamped === MAX_TEAM_MEMBERS ? FULL_TEAM_DISCOUNT_FEE : clamped * FEE_PER_MEMBER;
}

export function getTeamFeeBreakdown(memberCount: number): {
  memberCount: number;
  perMemberFee: number;
  baseAmount: number;
  discountAmount: number;
  totalAmount: number;
  isFullTeamDiscount: boolean;
  summaryText: string;
} {
  const count = Math.min(
    MAX_TEAM_MEMBERS,
    Math.max(MIN_TEAM_MEMBERS, Math.floor(Number.isFinite(memberCount) ? memberCount : 1))
  );
  const baseAmount = count * FEE_PER_MEMBER;
  const totalAmount = calculateTeamFee(count);
  const discountAmount = Math.max(0, baseAmount - totalAmount);
  const isFullTeamDiscount = count === MAX_TEAM_MEMBERS;
  const summaryText = isFullTeamDiscount
    ? `4 members bundle: ₹${totalAmount} (Save ₹${discountAmount} off ₹${baseAmount})`
    : `${count} ${count === 1 ? 'member' : 'members'} × ₹${FEE_PER_MEMBER} = ₹${totalAmount}`;

  return {
    memberCount: count,
    perMemberFee: FEE_PER_MEMBER,
    baseAmount,
    discountAmount,
    totalAmount,
    isFullTeamDiscount,
    summaryText,
  };
}
