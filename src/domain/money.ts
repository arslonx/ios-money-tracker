export const MAX_AMOUNT = 999_999_999_999;

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** `₩12,500`, `-₩3,000`, or with `sign: true` `+₩12,500`. */
export function formatKRW(n: number, opts: { sign?: boolean } = {}): string {
  const v = Math.round(n);
  const abs = group(Math.abs(v).toString());
  if (v < 0) return `-₩${abs}`;
  if (opts.sign && v > 0) return `+₩${abs}`;
  return `₩${abs}`;
}

/** Short form for chart axes and tight spots: ₩950, ₩12K, ₩1.2M. */
export function formatCompactKRW(n: number): string {
  const v = Math.round(n);
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  const trim = (x: number) => (x >= 100 ? Math.round(x).toString() : (Math.round(x * 10) / 10).toString());
  if (abs >= 1_000_000_000) return `${sign}₩${trim(abs / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `${sign}₩${trim(abs / 1_000_000)}M`;
  if (abs >= 10_000) return `${sign}₩${trim(abs / 1_000)}K`;
  return `${sign}₩${group(abs.toString())}`;
}

/** Accepts "12,500", "₩12500", "12500원". Returns null for anything that isn't a whole, non-negative amount. */
export function parseKRW(input: string): number | null {
  const cleaned = input.replace(/[₩,\s원]/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) && n <= MAX_AMOUNT ? n : null;
}

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | '000';

/** Keypad entry. Ignores keys that would overflow MAX_AMOUNT. */
export function appendKey(current: number, key: KeypadKey): number {
  if (current === 0 && (key === '0' || key === '00' || key === '000')) return 0;
  const next = Number(`${current}${key}`);
  return next > MAX_AMOUNT ? current : next;
}

export function backspace(current: number): number {
  return Math.floor(current / 10);
}

export function isValidAmount(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && n <= MAX_AMOUNT;
}

export function sum(values: readonly number[]): number {
  let s = 0;
  for (const v of values) s += v;
  return s;
}

export function roundDownTo(n: number, step: number): number {
  return n <= 0 ? 0 : Math.floor(n / step) * step;
}

export function roundUpTo(n: number, step: number): number {
  return n <= 0 ? 0 : Math.ceil(n / step) * step;
}
