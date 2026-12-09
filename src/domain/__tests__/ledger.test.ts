import { describe, expect, it } from 'vitest';
import { accountBalances, filterTransactions, groupByDay, outflowLimit, periodTotals, spendableBalance } from '../ledger';
import { periodOf } from '../period';
import type { Account } from '../types';
import { SAVINGS, tx } from './fixtures';

const accounts: Account[] = [
  { id: 'card', name: 'Card', kind: 'card', openingBalance: 100_000, order: 0, createdAt: 0 },
  { id: 'sav', name: 'Savings', kind: 'savings', openingBalance: 50_000, order: 1, createdAt: 0 },
];

describe('balances', () => {
  it('applies expenses, income, transfers and debts', () => {
    const txs = [
      tx({ type: 'income', amount: 3_000_000, date: '2026-12-10' }),
      tx({ type: 'expense', amount: 12_500, date: '2026-12-11' }),
      tx({ type: 'transfer', amount: 500_000, date: '2026-12-11', toAccountId: 'sav' }),
      tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 30_000, date: '2026-12-12' }),
      tx({ type: 'debt', debtAction: 'collect', debtId: 'd', amount: 10_000, date: '2026-12-13' }),
      tx({ type: 'debt', debtAction: 'borrow', debtId: 'e', amount: 5_000, date: '2026-12-13' }),
      tx({ type: 'debt', debtAction: 'repay', debtId: 'e', amount: 5_000, date: '2026-12-14' }),
    ];
    const b = accountBalances(accounts, txs);
    expect(b.get('card')).toBe(100_000 + 3_000_000 - 12_500 - 500_000 - 30_000 + 10_000);
    expect(b.get('sav')).toBe(550_000);
    expect(accountBalances(accounts, txs, '2026-12-10').get('card')).toBe(3_100_000);
  });
});

describe('periodTotals', () => {
  it('excludes transfers and debts from income/spending, counts savings and lending', () => {
    const p = periodOf('2026-12-15');
    const txs = [
      tx({ type: 'income', amount: 3_000_000, date: '2026-12-10' }),
      tx({ type: 'expense', amount: 100_000, date: '2027-01-09' }),
      tx({ type: 'expense', amount: 999, date: '2026-12-09' }), // previous period
      tx({ type: 'transfer', amount: 500_000, date: '2026-12-20', toAccountId: 'sav' }),
      tx({ type: 'transfer', amount: 200_000, date: '2026-12-21', accountId: 'sav', toAccountId: 'card' }),
      tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 70_000, date: '2026-12-22' }),
    ];
    expect(periodTotals(txs, p, SAVINGS)).toEqual({ income: 3_000_000, expense: 100_000, saved: 300_000, debt: -70_000, left: 2_530_000 });
  });
});

describe('lending and borrowing in what is left', () => {
  const p = periodOf('2026-12-15');
  const base = tx({ type: 'income', amount: 1_000_000, date: '2026-12-10' });
  const left = (txs: ReturnType<typeof tx>[]) => periodTotals([base, ...txs], p, SAVINGS).left;
  it('lending lowers it, getting paid back restores it', () => {
    expect(left([tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 50_000, date: '2026-12-11' })])).toBe(950_000);
    expect(
      left([
        tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 50_000, date: '2026-12-11' }),
        tx({ type: 'debt', debtAction: 'collect', debtId: 'd', amount: 50_000, date: '2026-12-12' }),
      ]),
    ).toBe(1_000_000);
  });
  it('borrowing raises it, repaying lowers it again', () => {
    expect(left([tx({ type: 'debt', debtAction: 'borrow', debtId: 'e', amount: 30_000, date: '2026-12-11' })])).toBe(1_030_000);
    expect(
      left([
        tx({ type: 'debt', debtAction: 'borrow', debtId: 'e', amount: 30_000, date: '2026-12-11' }),
        tx({ type: 'debt', debtAction: 'repay', debtId: 'e', amount: 30_000, date: '2026-12-12' }),
      ]),
    ).toBe(1_000_000);
  });
  it('ignores lending done from a savings account', () => {
    expect(left([tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 50_000, date: '2026-12-11', accountId: 'sav' })])).toBe(1_000_000);
  });
});

describe('grouping and filtering', () => {
  const txs = [
    tx({ type: 'expense', amount: 5_000, date: '2026-12-11', note: 'Coffee', categoryId: 'cafe' }),
    tx({ type: 'expense', amount: 20_000, date: '2026-12-11', categoryId: 'food' }),
    tx({ type: 'income', amount: 1_000, date: '2026-12-12', categoryId: 'refund' }),
  ];
  it('groups by day newest first with totals', () => {
    const g = groupByDay(txs);
    expect(g.map((x) => x.date)).toEqual(['2026-12-12', '2026-12-11']);
    expect(g[1]!.expense).toBe(25_000);
  });
  it('filters by text, type, category and amount', () => {
    expect(filterTransactions(txs, { text: 'coff' })).toHaveLength(1);
    expect(filterTransactions(txs, { text: 'food' }, (t) => t.categoryId ?? '')).toHaveLength(1);
    expect(filterTransactions(txs, { types: ['expense'] })).toHaveLength(2);
    expect(filterTransactions(txs, { categoryIds: ['cafe', 'refund'] })).toHaveLength(2);
    expect(filterTransactions(txs, { minAmount: 5_000, maxAmount: 10_000 })).toHaveLength(1);
    expect(filterTransactions(txs, { from: '2026-12-12' })).toHaveLength(1);
  });
});

describe('outflowLimit', () => {
  const base = [
    tx({ id: 'dep', type: 'transfer', amount: 200_000, date: '2026-12-10', toAccountId: 'sav', goalId: 'g' }),
  ];
  it('caps transfers at the source balance', () => {
    expect(outflowLimit({ type: 'transfer', accountId: 'sav', toAccountId: 'card' }, accounts, base, SAVINGS)).toEqual({ limit: 250_000, source: 'account' });
    expect(outflowLimit({ type: 'transfer', accountId: 'card', toAccountId: 'sav' }, accounts, base, SAVINGS)).toEqual({ limit: 0, source: 'account' });
  });
  it('caps goal withdrawals at what the goal holds', () => {
    expect(outflowLimit({ type: 'transfer', accountId: 'sav', toAccountId: 'card', goalId: 'g' }, accounts, base, SAVINGS)).toEqual({ limit: 200_000, source: 'goal' });
  });
  it('limits any outflow from savings, but not card expenses or inflows', () => {
    expect(outflowLimit({ type: 'expense', accountId: 'sav' }, accounts, base, SAVINGS)?.limit).toBe(250_000);
    expect(outflowLimit({ type: 'debt', debtAction: 'lend', accountId: 'sav' }, accounts, base, SAVINGS)?.limit).toBe(250_000);
    expect(outflowLimit({ type: 'expense', accountId: 'card' }, accounts, base, SAVINGS)).toBeNull();
    expect(outflowLimit({ type: 'income', accountId: 'sav' }, accounts, base, SAVINGS)).toBeNull();
  });
  it('ignores the entry being edited', () => {
    const w = tx({ id: 'w', type: 'transfer', amount: 250_000, date: '2026-12-11', accountId: 'sav', toAccountId: 'card' });
    expect(outflowLimit({ type: 'transfer', accountId: 'sav', toAccountId: 'card' }, accounts, [...base, w], SAVINGS, 'w')?.limit).toBe(250_000);
  });
});

describe('starting balance date', () => {
  const dated: Account[] = [{ ...accounts[0]!, openingBalance: 358_453, openingDate: '2026-12-01' }, accounts[1]!];
  const txs = [
    tx({ type: 'debt', debtAction: 'lend', debtId: 'd', amount: 500_000, date: '2026-11-24' }),
    tx({ type: 'debt', debtAction: 'collect', debtId: 'd', amount: 500_000, date: '2026-12-02' }),
    tx({ type: 'expense', amount: 10_000, date: '2026-12-01' }),
  ];
  it('ignores entries before the date the balance was read', () => {
    expect(accountBalances(dated, txs).get('card')).toBe(358_453 + 500_000 - 10_000);
  });
  it('counts everything when no date is set', () => {
    expect(accountBalances([{ ...dated[0]!, openingDate: undefined }, accounts[1]!], txs).get('card')).toBe(358_453 - 10_000);
  });
  it('caps withdrawals using the same balance', () => {
    expect(outflowLimit({ type: 'transfer', accountId: 'card', toAccountId: 'sav' }, dated, txs, SAVINGS)?.limit).toBe(848_453);
  });
});

describe('spendableBalance', () => {
  it('leaves savings accounts out of the total', () => {
    const txs = [tx({ type: 'transfer', amount: 40_000, date: '2026-12-10', toAccountId: 'sav' })];
    const b = accountBalances(accounts, txs);
    expect(b.get('card')).toBe(60_000);
    expect(b.get('sav')).toBe(90_000);
    expect(spendableBalance(accounts, b)).toBe(60_000);
  });
});
