import { CalendarCheck, Loader2, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
  formatDate, MEMBERSHIP_PAYMENT_LABELS, MEMBERSHIP_PAYMENT_METHODS, MEMBERSHIP_PLANS, paymentPeriod, PLAN_LABELS, PLAN_PRICES, today,
  type Membership, type MembershipPaymentMethod, type MembershipPlan,
} from '@shared/membership';
import type { MembershipPayment } from '@shared/types';
import { api } from '@/api';
import { ErrorState } from '@/components/common/States';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useFetch } from '@/hooks/useFetch';
import { formatPrice } from '@/lib/format';
import { MembershipBadge } from './MembershipBadge';

interface MembershipData {
  membership: Membership;
  payments: MembershipPayment[];
}

const short = (date: string) => formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Admin: a business's membership, registering a payment (with the new date before saving) and the payment history.
 * Mount it with key={business.id}: each business starts with a fresh form and without the previous one's data.
 */
export function MembershipDialog({ business, open, onClose, onChanged }: {
  business: { id: string; name: string } | null;
  open: boolean;
  onClose: () => void;
  /** After a payment is registered or deleted, so the list refreshes. */
  onChanged: () => void;
}) {
  const { data, error, loading, reload, setData } = useFetch<MembershipData>(business ? `/admin/businesses/${business.id}/membership` : null);
  const [plan, setPlan] = useState<MembershipPlan>('monthly');
  const [method, setMethod] = useState<MembershipPaymentMethod>('cash');
  const [amount, setAmount] = useState(String(PLAN_PRICES.monthly));
  const [paidAt, setPaidAt] = useState(today());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<MembershipPayment | null>(null);

  // The form starts on the business's current plan, and follows it after a payment is registered or deleted.
  useEffect(() => {
    if (!data) return;
    const current = data.membership.plan ?? 'monthly';
    setPlan(current);
    setAmount(String(PLAN_PRICES[current]));
  }, [data?.membership.plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const changePlan = (value: MembershipPlan) => {
    setPlan(value);
    setAmount(String(PLAN_PRICES[value]));
  };

  const period = data ? paymentPeriod(data.membership.paidUntil, plan) : null;
  const continues = !!period && period.from !== today();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setSaving(true);
    try {
      const result = await api<MembershipData>(`/admin/businesses/${business.id}/membership/payments`, { method: 'POST', body: { plan, method, amount, paidAt, note } });
      setData(result);
      setNote('');
      toast.success(`Pago registrado: ${business.name} queda al día hasta el ${formatDate(result.membership.paidUntil!)}`);
      onChanged();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (payment: MembershipPayment) => {
    if (!business) return;
    setToRemove(null);
    setDeleting(payment.id);
    try {
      const result = await api<MembershipData>(`/admin/businesses/${business.id}/membership/payments/${payment.id}`, { method: 'DELETE' });
      setData(result);
      toast.success('Pago eliminado');
      onChanged();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <Dialog open={open && !!business} onOpenChange={(next) => !next && !saving && !deleting && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Membresía de {business?.name}</DialogTitle>
          <DialogDescription>Registrá los pagos en efectivo o por transferencia. La fecha de vencimiento se calcula sola.</DialogDescription>
        </DialogHeader>

        {error ? <ErrorState message={error} onRetry={reload} /> : loading || !data ? <Skeleton className="h-80 w-full" /> : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-secondary/60 px-4 py-3 text-sm">
              <MembershipBadge membership={data.membership} />
              <span className="text-muted-foreground">
                {data.membership.paidUntil
                  ? <>{data.membership.plan && `Plan ${PLAN_LABELS[data.membership.plan].toLowerCase()} · `}{data.membership.status === 'active' ? 'Vence' : 'Venció'} el {formatDate(data.membership.paidUntil)}</>
                  : 'Todavía no registró ningún pago'}
              </span>
            </div>

            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="membership-plan">Plan</Label>
                  <Select value={plan} onValueChange={(v) => changePlan(v as MembershipPlan)}>
                    <SelectTrigger id="membership-plan" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MEMBERSHIP_PLANS.map((p) => <SelectItem key={p} value={p}>{PLAN_LABELS[p]} · {formatPrice(PLAN_PRICES[p])}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="membership-method">Forma de pago</Label>
                  <Select value={method} onValueChange={(v) => setMethod(v as MembershipPaymentMethod)}>
                    <SelectTrigger id="membership-method" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MEMBERSHIP_PAYMENT_METHODS.map((m) => <SelectItem key={m} value={m}>{MEMBERSHIP_PAYMENT_LABELS[m]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="membership-amount">Monto ($)</Label>
                  <Input id="membership-amount" type="number" inputMode="decimal" min={1} step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`Ej: ${PLAN_PRICES[plan]}`} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="membership-paid-at">Fecha del pago</Label>
                  <Input id="membership-paid-at" type="date" required max={today()} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="membership-note">Nota (opcional)</Label>
                <Textarea id="membership-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej: Transferencia BROU, comprobante 48213" />
              </div>

              {period && (
                <div className="flex gap-3 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm">
                  <CalendarCheck className="mt-0.5 size-4 shrink-0 text-success-foreground" />
                  <p>
                    Cubre del <strong>{formatDate(period.from)}</strong> al <strong>{formatDate(period.until)}</strong>.
                    <span className="block text-muted-foreground">
                      {data.membership.status === 'overdue' ? 'Sigue desde el vencimiento, así que incluye los días que estuvo vencida.'
                        : continues ? 'Se suma después del vencimiento actual.'
                        : data.membership.paidUntil ? 'Estaba suspendida: el período empieza hoy.' : 'Es su primer pago: el período empieza hoy.'}
                    </span>
                  </p>
                </div>
              )}

              <DialogFooter>
                <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>Cerrar</Button>
                <Button type="submit" disabled={saving}>{saving && <Loader2 className="animate-spin" />} Registrar pago</Button>
              </DialogFooter>
            </form>

            <div className="space-y-2 border-t pt-4">
              <h3 className="font-medium">Historial de pagos</h3>
              {data.payments.length === 0 ? <p className="text-sm text-muted-foreground">Sin pagos registrados.</p> : (
                <ul className="divide-y rounded-lg border text-sm">
                  {data.payments.map((payment, index) => (
                    <li key={payment.id} className="flex items-start gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">
                          {formatPrice(payment.amount)} · {PLAN_LABELS[payment.plan]} · {MEMBERSHIP_PAYMENT_LABELS[payment.method]}
                        </p>
                        <p className="text-muted-foreground">Cubre del {short(payment.periodFrom)} al {short(payment.periodUntil)}</p>
                        <p className="text-xs text-muted-foreground">Pagó el {short(payment.paidAt)} · Registró {payment.registeredByName}</p>
                        {payment.note && <p className="mt-0.5 text-xs text-muted-foreground">{payment.note}</p>}
                      </div>
                      {index === 0 && (
                        <Button
                          size="icon" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive"
                          aria-label="Eliminar este pago" title="Eliminar este pago (vuelve al vencimiento anterior)"
                          disabled={!!deleting} onClick={() => setToRemove(payment)}
                        >
                          {deleting === payment.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}

        <AlertDialog open={!!toRemove} onOpenChange={(next) => !next && setToRemove(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Eliminar este pago?</AlertDialogTitle>
              <AlertDialogDescription>
                {toRemove && <>Se borra el pago de {formatPrice(toRemove.amount)} del {short(toRemove.paidAt)} y {business?.name} vuelve {toRemove.previousPaidUntil ? `a vencer el ${formatDate(toRemove.previousPaidUntil)}` : 'a quedar sin pagos'}. Si fue un error, podés registrarlo de nuevo.</>}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel variant="secondary">Cancelar</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => toRemove && void remove(toRemove)}>Eliminar pago</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
