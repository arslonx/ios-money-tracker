import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { deleteAccount, deleteTransaction, ensureDebt, restoreDeleted, saveTransaction } from '../repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('repo', () => {
  it('seeds default accounts and categories', async () => {
    expect((await db.accounts.toArray()).map((a) => a.name)).toEqual(['Bank card', 'Savings account']);
    expect(await db.categories.count()).toBeGreaterThan(10);
  });

  it('reuses an open debt for the same person and direction', async () => {
    const a = await ensureDebt('Minji', 'lent');
    await saveTransaction({ type: 'debt', debtId: a, debtAction: 'lend', amount: 10_000, date: '2026-12-01', accountId: 'acc-card', note: '' });
    expect(await ensureDebt(' minji ', 'lent')).toBe(a);
    expect(await ensureDebt('Minji', 'borrowed')).not.toBe(a);
  });

  it('deleting the last debt entry removes the person, and undo brings both back', async () => {
    const debtId = await ensureDebt('Jun', 'borrowed');
    const id = await saveTransaction({ type: 'debt', debtId, debtAction: 'borrow', amount: 5_000, date: '2026-12-01', accountId: 'acc-card', note: '' });
    const deleted = await deleteTransaction(id);
    expect(await db.debts.get(debtId)).toBeUndefined();
    await restoreDeleted(deleted!);
    expect(await db.debts.get(debtId)).toBeDefined();
    expect(await db.transactions.get(id)).toBeDefined();
  });

  it('editing clears fields removed in the form', async () => {
    const id = await saveTransaction({ type: 'transfer', amount: 1000, date: '2026-12-01', accountId: 'acc-card', toAccountId: 'acc-savings', goalId: 'g', note: '' });
    await saveTransaction({ type: 'expense', amount: 1000, date: '2026-12-01', accountId: 'acc-card', categoryId: 'cat-food', note: '' }, id);
    const tx = await db.transactions.get(id);
    expect(tx).toMatchObject({ type: 'expense', categoryId: 'cat-food' });
    expect(tx?.toAccountId).toBeUndefined();
    expect(tx?.goalId).toBeUndefined();
  });

  it('deleting an account can move its entries and drops self-transfers', async () => {
    await saveTransaction({ type: 'expense', amount: 1000, date: '2026-12-01', accountId: 'acc-savings', categoryId: 'cat-food', note: '' });
    await saveTransaction({ type: 'transfer', amount: 500, date: '2026-12-01', accountId: 'acc-card', toAccountId: 'acc-savings', note: '' });
    await deleteAccount('acc-savings', 'acc-card');
    const txs = await db.transactions.toArray();
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ type: 'expense', accountId: 'acc-card' });
  });
});

describe('account type', () => {
  it('can mark an account as savings', async () => {
    const { setAccountKind } = await import('../repo');
    const card = (await db.accounts.toArray()).find((a) => a.kind === 'card')!;
    await setAccountKind(card.id, 'savings');
    expect((await db.accounts.get(card.id))?.kind).toBe('savings');
  });
});
