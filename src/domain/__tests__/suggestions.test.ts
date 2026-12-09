import { describe, expect, it } from 'vitest';
import { periodOf } from '../period';
import { buildSuggestions, categoryAnomalies, forecastRemainingSpend, goalPlan, lastPeriodSummary, safeToSave } from '../suggestions';
import type { Goal, Transaction } from '../types';
import { SAVINGS, tx } from './fixtures';

const PAYDAY = 10;

/** Three full past periods spending ₩10,000/day on food, starting 2026-09-10. */
function history(): Transaction[] {
  const out: Transaction[] = [];
  for (const start of ['2026-09-10', '2026-10-10', '2026-11-10']) {
    const p = periodOf(start);
    out.push(tx({ type: 'income', amount: 3_000_000, date: p.start, categoryId: 'salary' }));
    let d = p.start;
    while (d <= p.end) {
      out.push(tx({ type: 'expense', amount: 10_000, date: d, categoryId: 'food' }));
      const [y, m, day] = d.split('-').map(Number) as [number, number, number];
      const next = new Date(Date.UTC(y, m - 1, day + 1));
      d = next.toISOString().slice(0, 10);
    }
  }
  return out;
}

describe('forecastRemainingSpend', () => {
  it('uses average daily spending from past periods', () => {
    const p = periodOf('2026-12-20');
    const f = forecastRemainingSpend(history(), p, '2026-12-20', PAYDAY);
    expect(f.basis).toBe('history');
    expect(f.dailyAvg).toBe(10_000);
    expect(f.expectedRemaining).toBe(20 * 10_000); // Dec 21 .. Jan 9
  });
  it('falls back to current pace without history', () => {
    const p = periodOf('2026-12-14');
    const txs = [tx({ type: 'expense', amount: 50_000, date: '2026-12-10' })];
    const f = forecastRemainingSpend(txs, p, '2026-12-14', PAYDAY);
    expect(f.basis).toBe('pace');
    expect(f.dailyAvg).toBe(10_000);
    expect(f.expectedRemaining).toBe(26 * 10_000);
  });
  it('averages only the days with data when history is partial', () => {
    const txs = [tx({ type: 'expense', amount: 100_000, date: '2026-11-30' })]; // 10 days of data in Nov period
    const f = forecastRemainingSpend(txs, periodOf('2026-12-15'), '2026-12-15', PAYDAY);
    expect(f.dailyAvg).toBe(10_000);
  });
  it('returns zero with no data', () => {
    expect(forecastRemainingSpend([], periodOf('2026-12-15'), '2026-12-15', PAYDAY)).toMatchObject({ basis: 'none', expectedRemaining: 0 });
  });
});

describe('safeToSave', () => {
  it('subtracts spent, saved, expected spending and a buffer', () => {
    const txs = [
      ...history(),
      tx({ type: 'income', amount: 3_000_000, date: '2026-12-10' }),
      tx({ type: 'expense', amount: 400_000, date: '2026-12-12' }),
      tx({ type: 'transfer', amount: 500_000, date: '2026-12-12', toAccountId: 'sav' }),
    ];
    const s = safeToSave(txs, periodOf('2026-12-20'), '2026-12-20', PAYDAY, SAVINGS);
    // 3,000,000 − 400,000 − 500,000 − 200,000 − 150,000 buffer
    expect(s.amount).toBe(1_750_000);
    expect(s.buffer).toBe(150_000);
  });
  it('never goes negative', () => {
    const txs = [tx({ type: 'income', amount: 100_000, date: '2026-12-10' }), tx({ type: 'expense', amount: 500_000, date: '2026-12-11' })];
    expect(safeToSave(txs, periodOf('2026-12-11'), '2026-12-11', PAYDAY, SAVINGS).amount).toBe(0);
  });
  it('subtracts money lent out but never counts borrowed money as spare', () => {
    const inc = tx({ type: 'income', amount: 100_000, date: '2026-12-10' });
    const at = (extra: ReturnType<typeof tx>) => safeToSave([inc, extra], periodOf('2026-12-11'), '2026-12-11', PAYDAY, SAVINGS).amount;
    expect(at(tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 40_000, date: '2026-12-10' }))).toBe(55_000);
    expect(at(tx({ type: 'debt', debtAction: 'borrow', debtId: 'e', amount: 40_000, date: '2026-12-10' }))).toBe(95_000);
  });
  it('ignores an old loan when judging spending history (no free ride on an empty month)', () => {
    const txs = [
      tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 500_000, date: '2026-11-24' }),
      tx({ type: 'income', amount: 1_000_000, date: '2026-12-01' }),
      tx({ type: 'expense', amount: 450_000, date: '2026-12-05' }),
    ];
    const period = periodOf('2026-12-10', 1);
    const f = forecastRemainingSpend(txs, period, '2026-12-10', 1);
    expect(f.basis).toBe('pace');
    expect(f.expectedRemaining).toBeGreaterThan(900_000);
    expect(safeToSave(txs, period, '2026-12-10', 1, SAVINGS).amount).toBe(0);
  });
  it('does not count money withdrawn from savings as spare', () => {
    const txs = [
      tx({ type: 'income', amount: 100_000, date: '2026-12-10' }),
      tx({ type: 'transfer', amount: 5_000_000, date: '2026-12-10', accountId: 'sav', toAccountId: 'card' }),
    ];
    const s = safeToSave(txs, periodOf('2026-12-11'), '2026-12-11', PAYDAY, SAVINGS);
    expect(s.saved).toBe(0);
    expect(s.amount).toBe(95_000);
  });
});

describe('categoryAnomalies', () => {
  it('flags a category well above its usual pace by the same day', () => {
    const txs = [...history(), tx({ type: 'expense', amount: 200_000, date: '2026-12-11', categoryId: 'food' })];
    // by Dec 14 (day index 4) usual food = 5 days × 10,000 = 50,000
    const a = categoryAnomalies(txs, periodOf('2026-12-14'), '2026-12-14', PAYDAY);
    expect(a).toEqual([{ categoryId: 'food', spent: 200_000, usual: 50_000 }]);
  });
  it('ignores small differences', () => {
    const txs = [...history(), tx({ type: 'expense', amount: 60_000, date: '2026-12-11', categoryId: 'food' })];
    expect(categoryAnomalies(txs, periodOf('2026-12-14'), '2026-12-14', PAYDAY)).toEqual([]);
  });
  it('flags big spending in a normally empty category', () => {
    const txs = [...history(), tx({ type: 'expense', amount: 80_000, date: '2026-12-11', categoryId: 'shop' })];
    expect(categoryAnomalies(txs, periodOf('2026-12-14'), '2026-12-14', PAYDAY)[0]).toMatchObject({ categoryId: 'shop', usual: 0 });
  });
  it('needs full past periods', () => {
    const txs = [tx({ type: 'expense', amount: 10_000, date: '2026-11-20', categoryId: 'food' }), tx({ type: 'expense', amount: 500_000, date: '2026-12-11', categoryId: 'food' })];
    expect(categoryAnomalies(txs, periodOf('2026-12-14'), '2026-12-14', PAYDAY)).toEqual([]);
  });
});

describe('goalPlan', () => {
  const created = new Date(2026, 8, 1).getTime(); // Sep 1 2026
  const goal: Goal = { id: 'g', name: 'Trip', target: 3_000_000, deadline: '2027-05-20', icon: '✈️', color: '#007AFF', createdAt: created };
  const contrib = (date: string, amount: number) => tx({ type: 'transfer', amount, date, toAccountId: 'sav', goalId: 'g' });

  it('computes per-month amount and on-track when recent pace is enough', () => {
    const txs = [contrib('2026-09-15', 500_000), contrib('2026-10-15', 500_000), contrib('2026-11-15', 500_000)];
    const plan = goalPlan(goal, txs, SAVINGS, '2026-12-15', PAYDAY);
    // current Dec10 period .. May10 period = 6 periods; 1,500,000 / 6 = 250,000
    expect(plan).toMatchObject({ saved: 1_500_000, remaining: 1_500_000, periodsLeft: 6, perPeriod: 250_000, recentPace: 500_000, onTrack: true, etaPeriods: 3 });
  });
  it('is off track when saving too slowly', () => {
    const txs = [contrib('2026-11-15', 100_000)];
    const plan = goalPlan(goal, txs, SAVINGS, '2026-12-15', PAYDAY);
    expect(plan.onTrack).toBe(false);
    expect(plan.perPeriod).toBe(484_000); // ceil(2,900,000 / 6) rounded up to 1,000
  });
  it('withdrawals reduce progress', () => {
    const txs = [contrib('2026-11-15', 300_000), tx({ type: 'transfer', amount: 100_000, date: '2026-11-20', accountId: 'sav', toAccountId: 'card', goalId: 'g' })];
    expect(goalPlan(goal, txs, SAVINGS, '2026-12-15', PAYDAY).saved).toBe(200_000);
  });
  it('is done when target is reached', () => {
    const plan = goalPlan(goal, [contrib('2026-11-15', 3_000_000)], SAVINGS, '2026-12-15', PAYDAY);
    expect(plan).toMatchObject({ done: true, progress: 1, onTrack: true, remaining: 0 });
  });
  it('is overdue after the deadline', () => {
    const plan = goalPlan(goal, [], SAVINGS, '2027-06-01', PAYDAY);
    expect(plan).toMatchObject({ overdue: true, onTrack: false });
  });
  it('unknown on-track state without history', () => {
    const fresh = { ...goal, createdAt: new Date(2026, 11, 12).getTime() };
    expect(goalPlan(fresh, [], SAVINGS, '2026-12-15', PAYDAY).onTrack).toBeNull();
  });
});

describe('lastPeriodSummary', () => {
  const txs = [tx({ type: 'income', amount: 3_000_000, date: '2026-11-10' }), tx({ type: 'expense', amount: 2_100_000, date: '2026-11-20' }), tx({ type: 'transfer', amount: 500_000, date: '2026-11-21', toAccountId: 'sav' })];
  it('shows leftover early in the new period', () => {
    expect(lastPeriodSummary(txs, '2026-12-12', PAYDAY, SAVINGS)).toMatchObject({ leftover: 400_000, period: { start: '2026-11-10' } });
  });
  it('hides after the first week', () => {
    expect(lastPeriodSummary(txs, '2026-12-17', PAYDAY, SAVINGS)).toBeNull();
  });
});

describe('buildSuggestions', () => {
  it('prompts for income when none logged', () => {
    const s = buildSuggestions({ txs: [tx({ type: 'expense', amount: 1000, date: '2026-12-20' })], categories: [], goals: [], savingsIds: SAVINGS, today: '2026-12-20', payday: PAYDAY });
    expect(s[0]?.action?.kind).toBe('addIncome');
  });
  it('offers a move-to-savings action and respects dismissals', () => {
    const txs = [...history(), tx({ type: 'income', amount: 3_000_000, date: '2026-12-10' })];
    const input = { txs, categories: [], goals: [], savingsIds: SAVINGS, today: '2026-12-20', payday: PAYDAY };
    const s = buildSuggestions(input);
    const safe = s.find((x) => x.id.startsWith('safe:'));
    expect(safe?.action).toMatchObject({ kind: 'moveToSavings' });
    expect(buildSuggestions({ ...input, dismissed: new Set([safe!.id]) }).some((x) => x.id === safe!.id)).toBe(false);
  });
});
