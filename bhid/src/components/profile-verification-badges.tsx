import VerificationBadge from "@/components/verification-badge";
import { getEffectiveVerificationLevel } from "@/lib/membership";

type Props = {
  verificationLevel: number;
  membershipTier?: string | null;
};

export default function ProfileVerificationBadges({
  verificationLevel,
  membershipTier,
}: Props) {
  return (
    <VerificationBadge
      level={getEffectiveVerificationLevel(verificationLevel, membershipTier)}
    />
  );
}
