import type { ISODate } from './types';

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n: number) => n.toString().padStart(2, '0');

export function toISO(y: number, m: number, d: number): ISODate {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseISO(iso: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { y: y!, m: m!, d: d! };
}

export function isISODate(v: unknown): v is ISODate {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const { y, m, d } = parseISO(v);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function dateToISO(date: Date): ISODate {
  return toISO(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function todayISO(): ISODate {
  return dateToISO(new Date());
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// Day arithmetic in UTC so DST/time zones never shift a date.
const toDayNumber = (iso: ISODate) => {
  const { y, m, d } = parseISO(iso);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

export function addDays(iso: ISODate, n: number): ISODate {
  const dt = new Date((toDayNumber(iso) + n) * 86_400_000);
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Whole days from a to b (b - a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return toDayNumber(b) - toDayNumber(a);
}

export function addMonths(y: number, m: number, n: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + n;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

export function weekday(iso: ISODate): number {
  const { y, m, d } = parseISO(iso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** "Dec 10" or "Dec 10, 2025" */
export function formatShortDate(iso: ISODate, withYear = false): string {
  const { y, m, d } = parseISO(iso);
  return `${MONTHS_SHORT[m - 1]} ${d}${withYear ? `, ${y}` : ''}`;
}

/** "Today", "Yesterday", "Mon, Dec 8", or with year when not this year. */
export function formatDayHeading(iso: ISODate, today: ISODate = todayISO()): string {
  const delta = diffDays(iso, today);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Yesterday';
  const sameYear = parseISO(iso).y === parseISO(today).y;
  return `${WEEKDAYS_SHORT[weekday(iso)]}, ${formatShortDate(iso, !sameYear)}`;
}
