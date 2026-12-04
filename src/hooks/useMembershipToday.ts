import { useEffect, useMemo, useState } from 'react';
import { membership, today, type Membership } from '@shared/membership';

/** Today's date in Montevideo, updated when the day changes (checked every minute and when the tab comes back). */
export function useToday() {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const check = () => setDay(today());
    const timer = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return day;
}

/**
 * The membership recomputed for today. The server computes the status once per response, and the panel can stay
 * open across days: without this it would keep saying "Activa" after the paid-until date passed.
 */
export function useMembershipToday(current: Membership | null | undefined): Membership | null {
  const day = useToday();
  const plan = current?.plan ?? null;
  const paidUntil = current ? current.paidUntil : undefined;
  return useMemo(
    () => (paidUntil === undefined ? null : membership({ membershipPlan: plan, membershipPaidUntil: paidUntil }, day)),
    [plan, paidUntil, day],
  );
}
