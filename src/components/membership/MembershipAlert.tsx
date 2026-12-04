import { CalendarX, CircleAlert } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { membershipMessage, type Membership } from '@shared/membership';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

/** Panel-wide notice for the owner once the membership is overdue or suspended (the reminder before it ends lives in the Resumen card). */
export function MembershipAlert({ membership }: { membership: Membership }) {
  const { pathname } = useLocation();
  if (membership.status === 'active') return null;
  const suspended = membership.status === 'suspended';
  return (
    <Alert variant={suspended ? 'destructive' : 'warning'} className={`mb-5 ${suspended ? 'border-destructive/40 bg-destructive/5' : ''}`}>
      {suspended ? <CalendarX /> : <CircleAlert />}
      <AlertTitle>{suspended ? (membership.paidUntil ? 'Tu membresía está suspendida' : 'Tu negocio todavía no está publicado') : 'Tu membresía está vencida'}</AlertTitle>
      <AlertDescription>
        <p>{membershipMessage(membership)}{suspended && ' Podés seguir usando el panel y editando tu información.'}</p>
        {pathname !== '/dashboard' && <p><Link to="/dashboard" className="font-medium underline underline-offset-2">Ver cómo pagar</Link></p>}
      </AlertDescription>
    </Alert>
  );
}
