import { describe, expect, it } from 'vitest';
import { buildBackup, needsBackupReminder, validateBackup } from '../backup';
import { debtSummary, findOpenDebt, knownPeople } from '../debts';
import type { AppData, Debt } from '../types';
import { tx } from './fixtures';

const debts: Debt[] = [
  { id: 'd1', person: 'Minji', direction: 'lent', note: '', createdAt: 1 },
  { id: 'd2', person: 'Jun', direction: 'borrowed', note: '', createdAt: 2 },
  { id: 'd3', person: 'Sora', direction: 'lent', note: '', createdAt: 3, settledAt: 10 },
];
const txs = [
  tx({ type: 'debt', debtId: 'd1', debtAction: 'lend', amount: 50_000, date: '2026-12-01' }),
  tx({ type: 'debt', debtId: 'd1', debtAction: 'lend', amount: 20_000, date: '2026-12-03' }),
  tx({ type: 'debt', debtId: 'd1', debtAction: 'collect', amount: 30_000, date: '2026-12-05' }),
  tx({ type: 'debt', debtId: 'd2', debtAction: 'borrow', amount: 100_000, date: '2026-12-02' }),
  tx({ type: 'debt', debtId: 'd2', debtAction: 'repay', amount: 100_000, date: '2026-12-08' }),
  tx({ type: 'debt', debtId: 'd3', debtAction: 'lend', amount: 10_000, date: '2026-12-08' }),
];

describe('debts', () => {
  it('computes outstanding per person and totals', () => {
    const s = debtSummary(debts, txs);
    expect(s.owedToMe).toBe(40_000);
    expect(s.iOwe).toBe(0);
    const minji = s.lines.find((l) => l.debt.id === 'd1')!;
    expect(minji).toMatchObject({ principal: 70_000, paid: 30_000, outstanding: 40_000, settled: false });
    expect(s.lines.find((l) => l.debt.id === 'd2')!.settled).toBe(true);
    expect(s.lines.find((l) => l.debt.id === 'd3')!).toMatchObject({ outstanding: 0, settled: true });
  });
  it('finds open debt by person case-insensitively', () => {
    expect(findOpenDebt(debts, txs, ' minji ', 'lent')?.id).toBe('d1');
    expect(findOpenDebt(debts, txs, 'Jun', 'borrowed')).toBeUndefined();
    expect(knownPeople(debts)).toEqual(['Sora', 'Jun', 'Minji']);
  });
});

const data: AppData = {
  accounts: [{ id: 'card', name: 'Card', kind: 'card', openingBalance: 0, order: 0, createdAt: 0 }],
  categories: [{ id: 'food', name: 'Food', kind: 'expense', icon: '🍜', color: '#f00', order: 0 }],
  transactions: [tx({ type: 'expense', amount: 1000, date: '2026-12-01', categoryId: 'food' })],
  budgets: [{ id: 'b', categoryId: null, amount: 100_000 }],
  goals: [],
  debts: [],
  meta: [{ key: 'payday', value: 10 }],
};

describe('backup', () => {
  it('round-trips through JSON', () => {
    const r = validateBackup(JSON.parse(JSON.stringify(buildBackup(data))));
    expect(r.ok).toBe(true);
  });
  it('rejects foreign files', () => {
    expect(validateBackup({ hello: 1 }).ok).toBe(false);
    expect(validateBackup(null).ok).toBe(false);
  });
  it('rejects bad amounts and broken references', () => {
    const bad = buildBackup({ ...data, transactions: [{ ...data.transactions[0]!, amount: 12.5 }] });
    expect(validateBackup(JSON.parse(JSON.stringify(bad)))).toMatchObject({ ok: false });
    const orphan = buildBackup({ ...data, transactions: [{ ...data.transactions[0]!, accountId: 'nope' }] });
    const r = validateBackup(JSON.parse(JSON.stringify(orphan)));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/missing account/);
  });
  it('accepts a starting balance date and rejects a broken one', () => {
    const withDate = (d: unknown) => JSON.parse(JSON.stringify(buildBackup({ ...data, accounts: [{ ...data.accounts[0]!, openingDate: d as string }] })));
    expect(validateBackup(withDate('2026-12-01')).ok).toBe(true);
    expect(validateBackup(withDate('Dec 1')).ok).toBe(false);
  });
  it('restores entries saved without a note field', () => {
    const raw = JSON.parse(JSON.stringify(buildBackup(data)));
    delete raw.data.transactions[0].note;
    const r = validateBackup(raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.backup.data.transactions[0]!.note).toBe('');
  });
  it('rejects duplicate ids', () => {
    const dup = buildBackup({ ...data, accounts: [data.accounts[0]!, data.accounts[0]!] });
    expect(validateBackup(JSON.parse(JSON.stringify(dup))).ok).toBe(false);
  });
  it('reminds after 30 days', () => {
    const day = 86_400_000;
    expect(needsBackupReminder(undefined, undefined, 100 * day)).toBe(false);
    expect(needsBackupReminder(undefined, 0, 29 * day)).toBe(false);
    expect(needsBackupReminder(undefined, 0, 30 * day)).toBe(true);
    expect(needsBackupReminder(40 * day, 0, 50 * day)).toBe(false);
    expect(needsBackupReminder(10 * day, 0, 41 * day)).toBe(true);
  });
});
