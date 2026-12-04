// Business membership: plans, prices and the status derived from the paid-until date.
// Pure functions on calendar dates ('YYYY-MM-DD', Montevideo time zone): no cron, the status is computed on every read.
import { TIMEZONE } from './business.js';

export const MEMBERSHIP_PLANS = ['monthly', 'annual'] as const;
export type MembershipPlan = (typeof MEMBERSHIP_PLANS)[number];

export const PLAN_LABELS: Record<MembershipPlan, string> = { monthly: 'Mensual', annual: 'Anual' };
/** Price of each plan, in pesos uruguayos. */
export const PLAN_PRICES: Record<MembershipPlan, number> = { monthly: 1250, annual: 12000 };
export const PLAN_MONTHS: Record<MembershipPlan, number> = { monthly: 1, annual: 12 };

export const MEMBERSHIP_PAYMENT_METHODS = ['cash', 'transfer'] as const;
export type MembershipPaymentMethod = (typeof MEMBERSHIP_PAYMENT_METHODS)[number];
export const MEMBERSHIP_PAYMENT_LABELS: Record<MembershipPaymentMethod, string> = { cash: 'Efectivo', transfer: 'Transferencia' };

/** Days after the paid-until date while the business stays visible (overdue) before it is suspended. */
export const GRACE_DAYS = 7;
/** Days before the paid-until date when the owner starts seeing a reminder. */
export const REMINDER_DAYS = 7;
/** Free days a new business gets on sign-up. 0: no trial, a business is suspended until its first payment. */
export const TRIAL_DAYS = 0;

/**
 * active: paid (dueSoon when it ends within REMINDER_DAYS).
 * overdue: past the paid-until date, within the grace days: still visible and taking orders.
 * suspended: past the grace days, or never paid: hidden from the site and refusing orders. The owner keeps the panel.
 */
export type MembershipStatus = 'active' | 'overdue' | 'suspended';

export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = { active: 'Activa', overdue: 'Vencida', suspended: 'Suspendida' };
export const MEMBERSHIP_STATUS_TONES: Record<MembershipStatus, 'success' | 'warning' | 'danger'> = { active: 'success', overdue: 'warning', suspended: 'danger' };

export interface Membership {
  plan: MembershipPlan | null;
  /** Last day covered, inclusive. Null when the business never paid. */
  paidUntil: string | null;
  status: MembershipStatus;
  /** Days from today to paidUntil: 0 on the last paid day, negative once overdue. Null when never paid. */
  daysLeft: number | null;
  /** Active and ending within REMINDER_DAYS. */
  dueSoon: boolean;
  /** Last day of the grace period (the business is suspended the day after). */
  graceUntil: string | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (value: unknown): value is string => typeof value === 'string' && DATE.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && toDate(value) === value;

// Calendar math in UTC, so daylight saving and the server's zone never shift a day.
const parse = (date: string) => new Date(`${date}T00:00:00Z`);
const toDate = (d: Date | string) => (typeof d === 'string' ? parse(d) : d).toISOString().slice(0, 10);

/** Today's date in Montevideo. */
export function today(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(date: string, days: number): string {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toDate(d);
}

/** Adds months keeping the day, or the month's last day when it has fewer (Jan 31 + 1 → Feb 28/29). */
export function addMonths(date: string, months: number): string {
  const d = parse(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toDate(d);
}

/** Whole days from a to b (positive when b is later). */
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000);

export function membershipStatus(paidUntil: string | null | undefined, on = today()): MembershipStatus {
  if (!paidUntil) return 'suspended';
  const daysLeft = daysBetween(on, paidUntil);
  if (daysLeft >= 0) return 'active';
  return -daysLeft <= GRACE_DAYS ? 'overdue' : 'suspended';
}

export function membership(business: { membershipPlan?: MembershipPlan | null; membershipPaidUntil?: string | null }, on = today()): Membership {
  const paidUntil = business.membershipPaidUntil ?? null;
  const status = membershipStatus(paidUntil, on);
  const daysLeft = paidUntil ? daysBetween(on, paidUntil) : null;
  return {
    plan: business.membershipPlan ?? null,
    paidUntil,
    status,
    daysLeft,
    dueSoon: status === 'active' && daysLeft !== null && daysLeft < REMINDER_DAYS,
    graceUntil: paidUntil ? addDays(paidUntil, GRACE_DAYS) : null,
  };
}

/** Visible on the site and taking orders (active or overdue). */
export const isMembershipVisible = (paidUntil: string | null | undefined, on = today()) => membershipStatus(paidUntil, on) !== 'suspended';

/** The oldest paid-until date that still counts as visible: the filter for public queries. */
export const visibleSince = (on = today()) => addDays(on, -GRACE_DAYS);

/**
 * The period a new payment covers. While the business is active or overdue it continues right after the paid-until
 * date (the overdue days are paid too); once suspended, or if it never paid, it starts today.
 */
export function paymentPeriod(paidUntil: string | null | undefined, plan: MembershipPlan, on = today()): { from: string; until: string } {
  const from = paidUntil && membershipStatus(paidUntil, on) !== 'suspended' ? addDays(paidUntil, 1) : on;
  return { from, until: addDays(addMonths(from, PLAN_MONTHS[plan]), -1) };
}

/** Paid-until date for a business created today: the end of the trial, or null without one. */
export const trialPaidUntil = (on = today(), days = TRIAL_DAYS) => (days > 0 ? addDays(on, days - 1) : null);

/** "4 de diciembre de 2026". */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('es-UY', { ...options, timeZone: 'UTC' }).format(parse(date));
}

/** A sentence for the owner about where the membership stands. */
export function membershipMessage(m: Membership): string {
  if (!m.paidUntil) return 'Tu negocio todavía no tiene la membresía paga, por eso no aparece en Detoke.';
  const until = formatDate(m.paidUntil);
  if (m.status === 'suspended') return `Tu membresía venció el ${until}. Tu negocio no aparece en Detoke ni recibe pedidos hasta que se registre el pago.`;
  if (m.status === 'overdue') return `Tu membresía venció el ${until}. Tenés tiempo hasta el ${formatDate(m.graceUntil!)} para pagarla antes de que tu negocio deje de aparecer.`;
  if (m.daysLeft === 0) return 'Tu membresía vence hoy.';
  if (m.dueSoon) return `Tu membresía vence el ${until} (${m.daysLeft === 1 ? 'mañana' : `en ${m.daysLeft} días`}).`;
  return `Tu membresía está al día hasta el ${until}.`;
}
