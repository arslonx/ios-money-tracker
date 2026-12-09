import { describe, expect, it } from 'vitest';
import { appendKey, backspace, formatCompactKRW, formatKRW, isValidAmount, MAX_AMOUNT, parseKRW, roundDownTo, roundUpTo } from '../money';

describe('formatKRW', () => {
  it('formats with won sign and grouping', () => {
    expect(formatKRW(12500)).toBe('₩12,500');
    expect(formatKRW(0)).toBe('₩0');
    expect(formatKRW(999)).toBe('₩999');
    expect(formatKRW(1_000_000)).toBe('₩1,000,000');
    expect(formatKRW(-3000)).toBe('-₩3,000');
    expect(formatKRW(5000, { sign: true })).toBe('+₩5,000');
    expect(formatKRW(0, { sign: true })).toBe('₩0');
  });
  it('compacts large values', () => {
    expect(formatCompactKRW(9500)).toBe('₩9,500');
    expect(formatCompactKRW(12_000)).toBe('₩12K');
    expect(formatCompactKRW(1_250_000)).toBe('₩1.3M');
    expect(formatCompactKRW(350_000_000)).toBe('₩350M');
    expect(formatCompactKRW(-2_000_000)).toBe('-₩2M');
  });
});

describe('parseKRW', () => {
  it('accepts common inputs', () => {
    expect(parseKRW('12,500')).toBe(12500);
    expect(parseKRW('₩ 7000')).toBe(7000);
    expect(parseKRW('3000원')).toBe(3000);
  });
  it('rejects decimals, negatives and junk', () => {
    expect(parseKRW('12.5')).toBeNull();
    expect(parseKRW('-100')).toBeNull();
    expect(parseKRW('abc')).toBeNull();
    expect(parseKRW('')).toBeNull();
    expect(parseKRW('9999999999999')).toBeNull();
  });
});

describe('keypad', () => {
  it('appends digits and zero groups', () => {
    let v = 0;
    v = appendKey(v, '1');
    v = appendKey(v, '2');
    v = appendKey(v, '000');
    expect(v).toBe(12000);
    expect(appendKey(5, '00')).toBe(500);
  });
  it('ignores leading zeros', () => {
    expect(appendKey(0, '0')).toBe(0);
    expect(appendKey(0, '000')).toBe(0);
  });
  it('never overflows', () => {
    expect(appendKey(MAX_AMOUNT, '9')).toBe(MAX_AMOUNT);
    expect(appendKey(99_999_999_999, '000')).toBe(99_999_999_999);
  });
  it('backspaces', () => {
    expect(backspace(12500)).toBe(1250);
    expect(backspace(7)).toBe(0);
    expect(backspace(0)).toBe(0);
  });
});

describe('helpers', () => {
  it('validates integer amounts', () => {
    expect(isValidAmount(100)).toBe(true);
    expect(isValidAmount(0)).toBe(false);
    expect(isValidAmount(1.5)).toBe(false);
    expect(isValidAmount('100')).toBe(false);
  });
  it('rounds to steps', () => {
    expect(roundDownTo(12_999, 1000)).toBe(12_000);
    expect(roundDownTo(-5, 1000)).toBe(0);
    expect(roundUpTo(12_001, 1000)).toBe(13_000);
    expect(roundUpTo(12_000, 1000)).toBe(12_000);
  });
});
