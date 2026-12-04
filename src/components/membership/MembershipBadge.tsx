import { MEMBERSHIP_STATUS_LABELS, MEMBERSHIP_STATUS_TONES, type Membership } from '@shared/membership';
import { Badge } from '@/components/ui/badge';

/** Activa, Por vencer, Vencida or Suspendida ("Sin pago" when the business never paid). */
export function MembershipBadge({ membership, className }: { membership: Membership; className?: string }) {
  if (!membership.paidUntil) return <Badge variant="danger" className={className}>Sin pago</Badge>;
  if (membership.dueSoon) return <Badge variant="warning" className={className}>Por vencer</Badge>;
  return <Badge variant={MEMBERSHIP_STATUS_TONES[membership.status]} className={className}>{MEMBERSHIP_STATUS_LABELS[membership.status]}</Badge>;
}
