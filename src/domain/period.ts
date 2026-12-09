import { addDays, addMonths, daysInMonth, diffDays, formatShortDate, parseISO, toISO } from './dates';
import type { ISODate } from './types';

export const DEFAULT_PAYDAY = 10;

/** Inclusive date range of one budget month, e.g. Dec 10 – Jan 9. */
export interface Period {
  start: ISODate;
  end: ISODate;
}

function clampPayday(payday: number): number {
  return Math.min(28, Math.max(1, Math.trunc(payday)));
}

function startFor(y: number, m: number, payday: number): ISODate {
  return toISO(y, m, Math.min(payday, daysInMonth(y, m)));
}

/** The budget period containing `date`. A period starts on `payday` and ends the day before the next payday. */
export function periodOf(date: ISODate, payday = DEFAULT_PAYDAY): Period {
  const p = clampPayday(payday);
  const { y, m, d } = parseISO(date);
  const startMonth = d >= p ? { y, m } : addMonths(y, m, -1);
  const next = addMonths(startMonth.y, startMonth.m, 1);
  return {
    start: startFor(startMonth.y, startMonth.m, p),
    end: addDays(startFor(next.y, next.m, p), -1),
  };
}

export function shiftPeriod(period: Period, n: number, payday = DEFAULT_PAYDAY): Period {
  const { y, m } = parseISO(period.start);
  const target = addMonths(y, m, n);
  return periodOf(startFor(target.y, target.m, clampPayday(payday)), payday);
}

/** Up to `count` periods immediately before `period`, most recent first. */
export function previousPeriods(period: Period, count: number, payday = DEFAULT_PAYDAY): Period[] {
  return Array.from({ length: count }, (_, i) => shiftPeriod(period, -(i + 1), payday));
}

export function inPeriod(date: ISODate, period: Period): boolean {
  return date >= period.start && date <= period.end;
}

export function periodLength(period: Period): number {
  return diffDays(period.start, period.end) + 1;
}

/** Days remaining after `today` until the period ends (0 on the last day). */
export function daysLeftAfter(today: ISODate, period: Period): number {
  return Math.max(0, diffDays(today, period.end));
}

export function samePeriod(a: Period, b: Period): boolean {
  return a.start === b.start && a.end === b.end;
}

/** "Dec 10 – Jan 9"; years are added when the period isn't in `currentYear`. */
export function periodLabel(period: Period, currentYear?: number): string {
  const sy = parseISO(period.start).y;
  const ey = parseISO(period.end).y;
  const showYear = currentYear !== undefined && (sy !== currentYear || ey !== currentYear);
  if (showYear && sy !== ey) return `${formatShortDate(period.start, true)} – ${formatShortDate(period.end, true)}`;
  if (showYear) return `${formatShortDate(period.start)} – ${formatShortDate(period.end, true)}`;
  return `${formatShortDate(period.start)} – ${formatShortDate(period.end)}`;
}

/** Short label for charts: the month the period starts in, e.g. "Dec". */
export function periodShortLabel(period: Period): string {
  return formatShortDate(period.start).split(' ')[0]!;
}
