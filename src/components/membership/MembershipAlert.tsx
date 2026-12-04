import { CalendarX, CircleAlert } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { membershipMessage, type Membership } from '@shared/membership';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useMembershipToday } from '@/hooks/useMembershipToday';

/** Panel-wide notice for the owner once the membership is overdue or suspended (the reminder before it ends lives in Resumen and Membresía). */
export function MembershipAlert({ membership: loaded }: { membership: Membership }) {
  const { pathname } = useLocation();
  const membership = useMembershipToday(loaded);
  // The Membresía page already says all of it.
  if (!membership || membership.status === 'active' || pathname === '/dashboard/membership') return null;
  const suspended = membership.status === 'suspended';
  return (
    <Alert variant={suspended ? 'destructive' : 'warning'} className={`mb-5 ${suspended ? 'border-destructive/40 bg-destructive/5' : ''}`}>
      {suspended ? <CalendarX /> : <CircleAlert />}
      <AlertTitle>{suspended ? (membership.paidUntil ? 'Tu membresía está suspendida' : 'Tu negocio todavía no está publicado') : 'Tu membresía está vencida'}</AlertTitle>
      <AlertDescription>
        <p>{membershipMessage(membership)}{suspended && ' Podés seguir usando el panel y editando tu información.'}</p>
        <Button asChild size="sm" variant="outline" className="mt-2 border-current/30 bg-transparent hover:bg-current/5"><Link to="/dashboard/membership">Ver membresía</Link></Button>
      </AlertDescription>
    </Alert>
  );
}
