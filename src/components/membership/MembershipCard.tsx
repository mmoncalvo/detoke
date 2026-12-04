import { CalendarClock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatDate, MEMBERSHIP_PAYMENT_LABELS, MEMBERSHIP_PAYMENT_METHODS, MEMBERSHIP_PLANS, membershipMessage, PLAN_LABELS, PLAN_MONTHS, PLAN_PRICES, type Membership } from '@shared/membership';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatPrice } from '@/lib/format';
import { MembershipBadge } from './MembershipBadge';

const methods = MEMBERSHIP_PAYMENT_METHODS.map((m) => MEMBERSHIP_PAYMENT_LABELS[m].toLowerCase()).join(' o por ');

/** Owner: where the membership stands, the plans and how to pay. */
export function MembershipCard({ membership }: { membership: Membership }) {
  return (
    <Card>
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="font-display text-lg">Membresía</CardTitle>
          <MembershipBadge membership={membership} />
        </div>
        <CardDescription>
          {membership.paidUntil
            ? <>{membership.plan && <>Plan {PLAN_LABELS[membership.plan].toLowerCase()} · </>}{membership.status === 'active' ? 'Vence' : 'Venció'} el {formatDate(membership.paidUntil)}</>
            : 'Sin pagos registrados'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {membership.dueSoon ? (
          <p className="flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2 text-warning-foreground">
            <CalendarClock className="mt-0.5 size-4 shrink-0" /> {membershipMessage(membership)} Renovala para que tu negocio siga apareciendo.
          </p>
        ) : membership.status === 'active' && <p className="text-muted-foreground">{membershipMessage(membership)}</p>}

        <div className="grid gap-2 sm:grid-cols-2">
          {MEMBERSHIP_PLANS.map((plan) => (
            <div key={plan} className={`rounded-lg border px-3 py-2.5 ${membership.plan === plan ? 'border-primary/40 bg-primary/5' : ''}`}>
              <p className="font-medium">{PLAN_LABELS[plan]}</p>
              <p className="font-display text-xl font-bold tabular-nums">{formatPrice(PLAN_PRICES[plan])}</p>
              <p className="text-xs text-muted-foreground">
                {PLAN_MONTHS[plan] === 1 ? 'por mes' : `por año (${formatPrice(PLAN_PRICES[plan] / PLAN_MONTHS[plan])} por mes)`}
              </p>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground">
          Pagás en {methods}. <Link to="/contact" className="font-medium text-foreground underline underline-offset-2 hover:text-primary">Escribinos</Link> para coordinar el pago y lo registramos en el día.
        </p>
      </CardContent>
    </Card>
  );
}
