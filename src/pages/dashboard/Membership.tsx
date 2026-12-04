import { CalendarClock, Receipt } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  formatDate, GRACE_DAYS, MEMBERSHIP_PAYMENT_LABELS, MEMBERSHIP_PAYMENT_METHODS, MEMBERSHIP_PLANS, membershipMessage, PLAN_LABELS, PLAN_MONTHS, PLAN_PRICES,
  type Membership as MembershipData,
} from '@shared/membership';
import type { OwnMembershipPayment } from '@shared/types';
import { EmptyState, ErrorState } from '@/components/common/States';
import { MembershipBadge } from '@/components/membership/MembershipBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/context/AuthContext';
import { useFetch } from '@/hooks/useFetch';
import { useMembershipToday } from '@/hooks/useMembershipToday';
import { useTitle } from '@/hooks/useTitle';
import { formatPrice } from '@/lib/format';

const methods = MEMBERSHIP_PAYMENT_METHODS.map((m) => MEMBERSHIP_PAYMENT_LABELS[m].toLowerCase()).join(' o por ');
const short = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' });

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{children}</p>
    </div>
  );
}

/** Owner: where the membership stands, its payments, the plans and how to pay. */
export default function Membership() {
  useTitle('Membresía');
  const { business, setBusiness } = useAuth();
  const { data, error, loading, reload } = useFetch<{ membership: MembershipData; payments: OwnMembershipPayment[] }>('/businesses/me/membership');

  // A payment registered or deleted while the page is open arrives live (business:status): fetch the history again.
  const livePaidUntil = business?.membership?.paidUntil;
  useEffect(() => {
    if (data && livePaidUntil !== undefined && livePaidUntil !== data.membership.paidUntil) reload();
  }, [livePaidUntil]); // eslint-disable-line react-hooks/exhaustive-deps

  // What was just fetched is the latest: the session's copy (alerts, Resumen) follows it.
  useEffect(() => {
    if (!data || !business?.membership) return;
    const { plan, paidUntil } = data.membership;
    if (business.membership.plan !== plan || business.membership.paidUntil !== paidUntil) setBusiness({ ...business, membership: data.membership });
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recomputed for today, so a page left open across days does not keep an old status.
  const membership = useMembershipToday(data?.membership);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data || !membership) return <div className="space-y-4"><Skeleton className="h-40 w-full" /><Skeleton className="h-56 w-full" /></div>;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="border-b">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="font-display text-lg">Tu membresía</CardTitle>
            <MembershipBadge membership={membership} />
          </div>
          <CardDescription>{membershipMessage(membership)}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {membership.dueSoon && (
            <p className="flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2 text-warning-foreground">
              <CalendarClock className="mt-0.5 size-4 shrink-0" /> Renovala antes del vencimiento para que tu negocio siga apareciendo sin cortes.
            </p>
          )}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Fact label="Plan">{membership.plan ? PLAN_LABELS[membership.plan] : '—'}</Fact>
            <Fact label={membership.status === 'active' ? 'Vence el' : 'Venció el'}>{membership.paidUntil ? formatDate(membership.paidUntil) : '—'}</Fact>
            <Fact label="Días restantes">
              {membership.daysLeft === null ? '—' : membership.daysLeft >= 0 ? membership.daysLeft : `Vencida hace ${-membership.daysLeft} ${membership.daysLeft === -1 ? 'día' : 'días'}`}
            </Fact>
          </div>
          <p className="text-muted-foreground">
            Si la membresía vence, tu negocio sigue apareciendo {GRACE_DAYS} días más. Después deja de mostrarse en Detoke y no recibe pedidos hasta que se registre el pago. El panel lo podés usar siempre.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="font-display text-lg">Planes y forma de pago</CardTitle>
          <CardDescription>Pagás en {methods}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-2 sm:grid-cols-2">
            {MEMBERSHIP_PLANS.map((plan) => (
              <div key={plan} className={`rounded-lg border px-4 py-3 ${membership.plan === plan ? 'border-primary/40 bg-primary/5' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{PLAN_LABELS[plan]}</p>
                  {membership.plan === plan && <span className="text-xs text-primary">Tu plan</span>}
                </div>
                <p className="font-display text-2xl font-bold tabular-nums">{formatPrice(PLAN_PRICES[plan])}</p>
                <p className="text-xs text-muted-foreground">
                  {PLAN_MONTHS[plan] === 1 ? 'por mes' : `por año (${formatPrice(PLAN_PRICES[plan] / PLAN_MONTHS[plan])} por mes)`}
                </p>
              </div>
            ))}
          </div>
          <p className="text-muted-foreground">
            <Link to="/contact" className="font-medium text-foreground underline underline-offset-2 hover:text-primary">Escribinos</Link> para coordinar el pago y lo registramos en el día. Si pagás antes de que venza, el nuevo período empieza cuando termina el actual, así que no perdés días.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="font-display text-lg">Historial de pagos</CardTitle>
        </CardHeader>
        <CardContent>
          {data.payments.length === 0 ? <EmptyState icon={Receipt} title="Todavía no hay pagos registrados" /> : (
            <ul className="divide-y text-sm">
              {data.payments.map((payment) => (
                <li key={payment.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-3">
                  <div>
                    <p className="font-medium">{PLAN_LABELS[payment.plan]} · del {short(payment.periodFrom)} al {short(payment.periodUntil)}</p>
                    <p className="text-xs text-muted-foreground">Pagado el {short(payment.paidAt)} · {MEMBERSHIP_PAYMENT_LABELS[payment.method]}</p>
                  </div>
                  <p className="font-display font-semibold tabular-nums">{formatPrice(payment.amount)}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
