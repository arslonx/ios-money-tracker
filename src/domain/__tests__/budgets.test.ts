import { describe, expect, it } from 'vitest';
import { budgetLines, budgetStatus } from '../budgets';
import { periodOf } from '../period';
import { tx } from './fixtures';

describe('budgetStatus', () => {
  it('is ok under 80%', () => expect(budgetStatus(100_000, 79_999).state).toBe('ok'));
  it('warns at 80%', () => expect(budgetStatus(100_000, 80_000).state).toBe('warning'));
  it('warns at exactly the limit', () => expect(budgetStatus(100_000, 100_000).state).toBe('warning'));
  it('is over above the limit', () => {
    const s = budgetStatus(100_000, 120_000);
    expect(s.state).toBe('over');
    expect(s.remaining).toBe(-20_000);
    expect(s.ratio).toBeCloseTo(1.2);
  });
  it('handles zero spending', () => expect(budgetStatus(50_000, 0)).toMatchObject({ state: 'ok', ratio: 0, remaining: 50_000 }));
});

describe('budgetLines', () => {
  it('uses only the current period and sorts worst first', () => {
    const p = periodOf('2026-12-20');
    const txs = [
      tx({ type: 'expense', amount: 90_000, date: '2026-12-15', categoryId: 'food' }),
      tx({ type: 'expense', amount: 10_000, date: '2026-12-15', categoryId: 'fun' }),
      tx({ type: 'expense', amount: 50_000, date: '2026-12-09', categoryId: 'fun' }), // previous period
      tx({ type: 'expense', amount: 60_000, date: '2027-01-09', categoryId: 'shop' }),
    ];
    const { overall, categories } = budgetLines(
      [
        { id: 'b1', categoryId: 'fun', amount: 100_000 },
        { id: 'b2', categoryId: 'food', amount: 100_000 },
        { id: 'b3', categoryId: 'shop', amount: 50_000 },
        { id: 'b0', categoryId: null, amount: 200_000 },
      ],
      txs,
      p,
    );
    expect(categories.map((c) => [c.budget.categoryId, c.state])).toEqual([
      ['shop', 'over'],
      ['food', 'warning'],
      ['fun', 'ok'],
    ]);
    expect(overall).toMatchObject({ spent: 160_000, state: 'warning' });
  });
});
