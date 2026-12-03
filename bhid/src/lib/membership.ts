export const MEMBERSHIP_TIERS = [
  "BASIC",
  "PREMIUM",
  "GOLD",
  "PLATINUM",
  "DIAMOND",
] as const;

export type MembershipTier = (typeof MEMBERSHIP_TIERS)[number];

export const PAID_MEMBERSHIP_TIERS = [
  "PREMIUM",
  "GOLD",
  "PLATINUM",
  "DIAMOND",
] as const;

export type PaidMembershipTier = (typeof PAID_MEMBERSHIP_TIERS)[number];

const verificationLevelByTier: Record<MembershipTier, number> = {
  BASIC: 0,
  PREMIUM: 1,
  GOLD: 2,
  PLATINUM: 3,
  DIAMOND: 4,
};

export function getEffectiveVerificationLevel(
  identityVerificationLevel: number,
  membershipTier: string | null | undefined
) {
  if (!membershipTier || !isMembershipTier(membershipTier)) {
    return identityVerificationLevel;
  }

  const membershipVerificationLevel = verificationLevelByTier[membershipTier];
  return membershipVerificationLevel > 0
    ? membershipVerificationLevel
    : identityVerificationLevel;
}

export const MEMBERSHIP_PRESENTATION: Record<
  MembershipTier,
  { label: string; className: string }
> = {
  BASIC: {
    label: "Basic",
    className: "border-zinc-500 bg-zinc-800 text-zinc-100",
  },
  PREMIUM: {
    label: "Premium",
    className: "border-sky-400 bg-sky-950 text-sky-200",
  },
  GOLD: {
    label: "Gold",
    className: "border-amber-400 bg-amber-950 text-amber-200",
  },
  PLATINUM: {
    label: "Platinum",
    className: "border-violet-400 bg-violet-950 text-violet-200",
  },
  DIAMOND: {
    label: "Diamond",
    className: "border-cyan-300 bg-cyan-950 text-cyan-100",
  },
};

export function isMembershipTier(value: string): value is MembershipTier {
  return MEMBERSHIP_TIERS.includes(value as MembershipTier);
}
