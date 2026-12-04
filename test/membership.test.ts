import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysBetween, isDate, membership, membershipMessage, membershipStatus, paymentPeriod, today, trialPaidUntil, visibleSince } from '../shared/membership.js';

describe('membership dates', () => {
  it('today is the date in Montevideo (UTC-3)', () => {
    expect(today(new Date('2026-12-04T02:30:00Z'))).toBe('2026-12-03');
    expect(today(new Date('2026-12-04T03:00:00Z'))).toBe('2026-12-04');
  });

  it('adds days and months across month ends and leap years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addMonths('2026-01-15', 1)).toBe('2026-02-15');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-12-10', 1)).toBe('2027-01-10');
    expect(addMonths('2026-03-31', 12)).toBe('2027-03-31');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
    expect(daysBetween('2026-12-01', '2026-12-08')).toBe(7);
    expect(daysBetween('2026-12-08', '2026-12-01')).toBe(-7);
  });

  it('validates dates', () => {
    expect(isDate('2026-02-28')).toBe(true);
    expect(isDate('2026-02-30')).toBe(false);
    expect(isDate('2026-13-01')).toBe(false);
    expect(isDate('04/12/2026')).toBe(false);
    expect(isDate(null)).toBe(false);
  });
});

describe('membership status', () => {
  it('is active through the paid-until day, overdue for 7 days, then suspended', () => {
    expect(membershipStatus('2026-12-10', '2026-12-03')).toBe('active');
    expect(membershipStatus('2026-12-10', '2026-12-10')).toBe('active');
    expect(membershipStatus('2026-12-10', '2026-12-11')).toBe('overdue');
    expect(membershipStatus('2026-12-10', '2026-12-17')).toBe('overdue');
    expect(membershipStatus('2026-12-10', '2026-12-18')).toBe('suspended');
    expect(membershipStatus(null, '2026-12-03')).toBe('suspended');
  });

  it('visibleSince matches the statuses', () => {
    const on = '2026-12-18';
    expect(visibleSince(on)).toBe('2026-12-11');
    expect(membershipStatus('2026-12-11', on)).toBe('overdue');
    expect(membershipStatus('2026-12-10', on)).toBe('suspended');
  });

  it('flags the last 7 days as due soon', () => {
    expect(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-03')).toMatchObject({ status: 'active', daysLeft: 7, dueSoon: false });
    expect(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-04')).toMatchObject({ status: 'active', daysLeft: 6, dueSoon: true });
    expect(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-10')).toMatchObject({ daysLeft: 0, dueSoon: true });
    expect(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-12')).toMatchObject({ status: 'overdue', daysLeft: -2, dueSoon: false, graceUntil: '2026-12-17' });
    expect(membership({}, '2026-12-03')).toMatchObject({ plan: null, paidUntil: null, status: 'suspended', daysLeft: null, graceUntil: null });
  });

  it('has a message for every case', () => {
    expect(membershipMessage(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-08'))).toBe('Tu membresía vence el 10 de diciembre de 2026 (en 2 días).');
    expect(membershipMessage(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-09'))).toContain('mañana');
    expect(membershipMessage(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-10'))).toBe('Tu membresía vence hoy.');
    expect(membershipMessage(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-12'))).toContain('hasta el 17 de diciembre');
    expect(membershipMessage(membership({ membershipPaidUntil: '2026-12-10' }, '2026-12-20'))).toContain('no aparece');
    expect(membershipMessage(membership({}, '2026-12-20'))).toContain('todavía no tiene');
  });
});

describe('payment period', () => {
  it('starts today when never paid or suspended', () => {
    expect(paymentPeriod(null, 'monthly', '2026-12-03')).toEqual({ from: '2026-12-03', until: '2027-01-02' });
    expect(paymentPeriod('2026-11-01', 'monthly', '2026-12-03')).toEqual({ from: '2026-12-03', until: '2027-01-02' });
    expect(paymentPeriod(null, 'annual', '2026-12-03')).toEqual({ from: '2026-12-03', until: '2027-12-02' });
  });

  it('continues after the paid-until date while active or overdue', () => {
    expect(paymentPeriod('2026-12-20', 'monthly', '2026-12-03')).toEqual({ from: '2026-12-21', until: '2027-01-20' });
    expect(paymentPeriod('2026-11-30', 'monthly', '2026-12-03')).toEqual({ from: '2026-12-01', until: '2026-12-31' });
    expect(paymentPeriod('2026-12-20', 'annual', '2026-12-03')).toEqual({ from: '2026-12-21', until: '2027-12-20' });
  });

  it('a trial is off by default', () => {
    expect(trialPaidUntil('2026-12-03')).toBeNull();
    expect(trialPaidUntil('2026-12-03', 14)).toBe('2026-12-16');
  });
});
