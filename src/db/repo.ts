import { debtLine, findOpenDebt } from '../domain/debts';
import type { Account, AccountKind, AppData, Budget, Category, Debt, DebtDirection, Goal, ID, MetaEntry, Transaction } from '../domain/types';
import { db, newId } from './db';

export type TxInput = Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;

export async function saveTransaction(input: TxInput, id?: ID): Promise<ID> {
  const now = Date.now();
  if (id) {
    const existing = await db.transactions.get(id);
    if (existing) {
      // put() replaces the record, so optional fields cleared in the form are really removed.
      await db.transactions.put({ ...input, note: input.note ?? '', id, createdAt: existing.createdAt, updatedAt: now });
      return id;
    }
  }
  const newTx: Transaction = { ...input, note: input.note ?? '', id: newId(), createdAt: now, updatedAt: now };
  await db.transactions.add(newTx);
  return newTx.id;
}

export interface Deleted {
  tx: Transaction;
  debt?: Debt;
}

export async function deleteTransaction(id: ID): Promise<Deleted | undefined> {
  const tx = await db.transactions.get(id);
  if (!tx) return undefined;
  await db.transactions.delete(id);
  let debt: Debt | undefined;
  if (tx.type === 'debt' && tx.debtId) {
    // Drop the person record once their last entry is gone; keep it for undo.
    if ((await db.transactions.where('debtId').equals(tx.debtId).count()) === 0) {
      debt = await db.debts.get(tx.debtId);
      await db.debts.delete(tx.debtId);
    }
  }
  return { tx, debt };
}

export async function restoreDeleted(d: Deleted): Promise<void> {
  await db.transaction('rw', db.transactions, db.debts, async () => {
    if (d.debt) await db.debts.put(d.debt);
    await db.transactions.put(d.tx);
  });
}

// Accounts
export async function saveAccount(a: Omit<Account, 'id' | 'order' | 'createdAt'> & { id?: ID }): Promise<ID> {
  if (a.id) {
    await db.accounts.update(a.id, { name: a.name, kind: a.kind, openingBalance: a.openingBalance, openingDate: a.openingDate });
    return a.id;
  }
  const order = (await db.accounts.count()) + 1;
  const id = newId();
  await db.accounts.add({ ...a, id, order, createdAt: Date.now() });
  return id;
}

export async function setAccountKind(id: ID, kind: AccountKind): Promise<void> {
  await db.accounts.update(id, { kind });
}

export async function accountUsage(id: ID): Promise<number> {
  return (await db.transactions.where('accountId').equals(id).count()) + (await db.transactions.where('toAccountId').equals(id).count());
}

/** Deletes the account. Its transactions move to `moveTo`, or are deleted when moveTo is undefined. */
export async function deleteAccount(id: ID, moveTo?: ID): Promise<void> {
  await db.transaction('rw', db.accounts, db.transactions, async () => {
    const from = await db.transactions.where('accountId').equals(id).toArray();
    const to = await db.transactions.where('toAccountId').equals(id).toArray();
    if (moveTo) {
      for (const t of from) await db.transactions.update(t.id, { accountId: moveTo });
      for (const t of to) await db.transactions.update(t.id, { toAccountId: moveTo });
      // A transfer that now goes from an account to itself is meaningless.
      const self = (await db.transactions.where('accountId').equals(moveTo).toArray()).filter((t) => t.type === 'transfer' && t.toAccountId === moveTo);
      await db.transactions.bulkDelete(self.map((t) => t.id));
    } else {
      await db.transactions.bulkDelete([...from, ...to].map((t) => t.id));
    }
    await db.accounts.delete(id);
  });
}

export async function reorder<T extends { id: ID; order: number }>(table: 'accounts' | 'categories', ids: ID[]): Promise<void> {
  const t = db[table] as unknown as { update: (id: ID, changes: Partial<T>) => Promise<number> };
  await db.transaction('rw', db[table], async () => {
    for (let i = 0; i < ids.length; i++) await t.update(ids[i]!, { order: i } as Partial<T>);
  });
}

// Categories
export async function saveCategory(c: Omit<Category, 'id' | 'order'> & { id?: ID }): Promise<ID> {
  if (c.id) {
    await db.categories.update(c.id, { name: c.name, icon: c.icon, color: c.color, kind: c.kind });
    return c.id;
  }
  const id = newId();
  const order = (await db.categories.where('kind').equals(c.kind).count()) + 100;
  await db.categories.add({ ...c, id, order });
  return id;
}

export async function categoryUsage(id: ID): Promise<number> {
  return db.transactions.where('categoryId').equals(id).count();
}

/** Deletes a category; its transactions move to `moveTo`. Its budget goes too. */
export async function deleteCategory(id: ID, moveTo?: ID): Promise<void> {
  await db.transaction('rw', db.categories, db.transactions, db.budgets, async () => {
    const txs = await db.transactions.where('categoryId').equals(id).toArray();
    for (const t of txs) {
      const next = { ...t, categoryId: moveTo };
      if (!moveTo) delete next.categoryId;
      await db.transactions.put(next);
    }
    await db.budgets.where('categoryId').equals(id).delete();
    await db.categories.delete(id);
  });
}

// Budgets
export async function setBudget(categoryId: ID | null, amount: number | null): Promise<void> {
  const existing = (await db.budgets.toArray()).find((b) => b.categoryId === categoryId);
  if (!amount) {
    if (existing) await db.budgets.delete(existing.id);
    return;
  }
  if (existing) await db.budgets.update(existing.id, { amount });
  else await db.budgets.add({ id: newId(), categoryId, amount } satisfies Budget);
}

// Goals
export async function saveGoal(g: Omit<Goal, 'id' | 'createdAt'> & { id?: ID }): Promise<ID> {
  if (g.id) {
    const existing = await db.goals.get(g.id);
    if (existing) {
      await db.goals.put({ ...g, id: g.id, createdAt: existing.createdAt });
      return g.id;
    }
  }
  const id = newId();
  await db.goals.add({ ...g, id, createdAt: Date.now() });
  return id;
}

export async function deleteGoal(id: ID): Promise<void> {
  await db.transaction('rw', db.goals, db.transactions, async () => {
    const txs = await db.transactions.where('goalId').equals(id).toArray();
    for (const t of txs) {
      const next = { ...t };
      delete next.goalId;
      await db.transactions.put(next);
    }
    await db.goals.delete(id);
  });
}

// Debts
/** Returns the open debt for this person/direction, creating it if needed. */
export async function ensureDebt(person: string, direction: DebtDirection): Promise<ID> {
  const [debts, txs] = await Promise.all([db.debts.toArray(), db.transactions.where('type').equals('debt').toArray()]);
  const open = findOpenDebt(debts, txs, person, direction);
  if (open) return open.id;
  const id = newId();
  await db.debts.add({ id, person: person.trim(), direction, note: '', createdAt: Date.now() });
  return id;
}

export async function updateDebt(id: ID, changes: Partial<Pick<Debt, 'person' | 'dueDate' | 'note' | 'settledAt'>>): Promise<void> {
  const d = await db.debts.get(id);
  if (!d) return;
  const next: Debt = { ...d, ...changes };
  if (changes.dueDate === undefined && 'dueDate' in changes) delete next.dueDate;
  if (changes.settledAt === undefined && 'settledAt' in changes) delete next.settledAt;
  await db.debts.put(next);
}

export async function deleteDebt(id: ID): Promise<void> {
  await db.transaction('rw', db.debts, db.transactions, async () => {
    await db.transactions.where('debtId').equals(id).delete();
    await db.debts.delete(id);
  });
}

export async function isDebtSettled(debtId: ID): Promise<boolean> {
  const d = await db.debts.get(debtId);
  if (!d) return true;
  return debtLine(d, await db.transactions.where('debtId').equals(debtId).toArray()).settled;
}

// Meta
export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value } satisfies MetaEntry);
}

// Backup
export async function exportAll(): Promise<AppData> {
  return db.transaction('r', [db.accounts, db.categories, db.transactions, db.budgets, db.goals, db.debts, db.meta], async () => ({
    accounts: await db.accounts.toArray(),
    categories: await db.categories.toArray(),
    transactions: await db.transactions.toArray(),
    budgets: await db.budgets.toArray(),
    goals: await db.goals.toArray(),
    debts: await db.debts.toArray(),
    meta: await db.meta.toArray(),
  }));
}

export async function replaceAll(data: AppData): Promise<void> {
  await db.transaction('rw', [db.accounts, db.categories, db.transactions, db.budgets, db.goals, db.debts, db.meta], async () => {
    await Promise.all([db.accounts.clear(), db.categories.clear(), db.transactions.clear(), db.budgets.clear(), db.goals.clear(), db.debts.clear(), db.meta.clear()]);
    await db.accounts.bulkAdd(data.accounts);
    await db.categories.bulkAdd(data.categories);
    await db.transactions.bulkAdd(data.transactions);
    await db.budgets.bulkAdd(data.budgets);
    await db.goals.bulkAdd(data.goals);
    await db.debts.bulkAdd(data.debts);
    await db.meta.bulkAdd(data.meta);
  });
}

export async function eraseAll(): Promise<void> {
  await db.delete();
  await db.open();
}
