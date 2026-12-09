import { describe, expect, it } from 'vitest';
import { addDays, diffDays, isISODate } from '../dates';
import { daysLeftAfter, inPeriod, periodLabel, periodLength, periodOf, previousPeriods, shiftPeriod } from '../period';

describe('periodOf (payday 10)', () => {
  it('starts on the 10th', () => {
    expect(periodOf('2026-12-10')).toEqual({ start: '2026-12-10', end: '2027-01-09' });
  });
  it('the 9th belongs to the previous period', () => {
    expect(periodOf('2026-12-09')).toEqual({ start: '2026-11-10', end: '2026-12-09' });
  });
  it('mid-month', () => {
    expect(periodOf('2026-06-25')).toEqual({ start: '2026-06-10', end: '2026-07-09' });
  });
  it('first of the month', () => {
    expect(periodOf('2026-03-01')).toEqual({ start: '2026-02-10', end: '2026-03-09' });
  });
  it('crosses the year forward', () => {
    expect(periodOf('2026-12-31')).toEqual({ start: '2026-12-10', end: '2027-01-09' });
    expect(periodOf('2027-01-09')).toEqual({ start: '2026-12-10', end: '2027-01-09' });
  });
  it('crosses the year backward', () => {
    expect(periodOf('2027-01-01')).toEqual({ start: '2026-12-10', end: '2027-01-09' });
    expect(periodOf('2027-01-10')).toEqual({ start: '2027-01-10', end: '2027-02-09' });
  });
  it('handles February in leap and non-leap years', () => {
    expect(periodLength(periodOf('2026-02-15'))).toBe(28);
    expect(periodLength(periodOf('2028-02-15'))).toBe(29);
    expect(periodOf('2028-02-29')).toEqual({ start: '2028-02-10', end: '2028-03-09' });
  });
  it('periods are contiguous for a whole year', () => {
    let p = periodOf('2026-01-15');
    for (let i = 0; i < 24; i++) {
      const next = shiftPeriod(p, 1);
      expect(next.start).toBe(addDays(p.end, 1));
      p = next;
    }
  });
  it('every day maps into a period containing it', () => {
    for (let d = '2025-12-01'; d <= '2027-02-28'; d = addDays(d, 1)) {
      const p = periodOf(d);
      expect(inPeriod(d, p)).toBe(true);
      expect(p.start.endsWith('-10')).toBe(true);
      expect(p.end.endsWith('-09')).toBe(true);
    }
  });
});

describe('other paydays', () => {
  it('payday 1 gives calendar months', () => {
    expect(periodOf('2026-02-14', 1)).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
  it('payday 25', () => {
    expect(periodOf('2026-12-24', 25)).toEqual({ start: '2026-11-25', end: '2026-12-24' });
    expect(periodOf('2026-12-25', 25)).toEqual({ start: '2026-12-25', end: '2027-01-24' });
  });
});

describe('navigation', () => {
  it('shifts across years', () => {
    expect(shiftPeriod(periodOf('2026-12-15'), 1)).toEqual({ start: '2027-01-10', end: '2027-02-09' });
    expect(shiftPeriod(periodOf('2027-01-15'), -1)).toEqual({ start: '2026-12-10', end: '2027-01-09' });
    expect(shiftPeriod(periodOf('2026-12-15'), -12)).toEqual({ start: '2025-12-10', end: '2026-01-09' });
  });
  it('lists previous periods newest first', () => {
    const prev = previousPeriods(periodOf('2027-01-05'), 3);
    expect(prev.map((p) => p.start)).toEqual(['2026-11-10', '2026-10-10', '2026-09-10']);
  });
  it('counts days left', () => {
    const p = periodOf('2026-12-10');
    expect(daysLeftAfter('2026-12-10', p)).toBe(30);
    expect(daysLeftAfter('2027-01-09', p)).toBe(0);
  });
});

describe('labels', () => {
  it('formats a period label', () => {
    expect(periodLabel(periodOf('2026-12-20'))).toBe('Dec 10 – Jan 9');
    expect(periodLabel(periodOf('2026-06-20'), 2026)).toBe('Jun 10 – Jul 9');
    expect(periodLabel(periodOf('2026-12-20'), 2026)).toBe('Dec 10, 2026 – Jan 9, 2027');
    expect(periodLabel(periodOf('2025-06-20'), 2026)).toBe('Jun 10 – Jul 9, 2025');
  });
});

describe('dates', () => {
  it('validates ISO dates', () => {
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('2028-02-29')).toBe(true);
    expect(isISODate('2026-13-01')).toBe(false);
    expect(isISODate('2026-1-01')).toBe(false);
  });
  it('day math across DST-free UTC', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-10', '2027-01-09')).toBe(30);
  });
});
