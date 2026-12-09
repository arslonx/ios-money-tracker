import Dexie, { type EntityTable } from 'dexie';
import { DEFAULT_ACCOUNTS, DEFAULT_CATEGORIES } from '../domain/defaults';
import type { Account, Budget, Category, Debt, Goal, MetaEntry, Transaction } from '../domain/types';

export class WonDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  debts!: EntityTable<Debt, 'id'>;
  meta!: EntityTable<MetaEntry, 'key'>;

  constructor(name = 'won') {
    super(name);
    this.version(1).stores({
      accounts: 'id, order',
      categories: 'id, kind, order',
      transactions: 'id, date, type, accountId, toAccountId, categoryId, goalId, debtId',
      budgets: 'id, categoryId',
      goals: 'id',
      debts: 'id, person',
      meta: 'key',
    });
    this.on('populate', (tx) => {
      const now = Date.now();
      void tx.table('accounts').bulkAdd(DEFAULT_ACCOUNTS.map((a, i) => ({ ...a, order: i, createdAt: now })));
      void tx.table('categories').bulkAdd(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, order: i })));
      void tx.table('meta').add({ key: 'createdAt', value: now });
    });
  }
}

export const db = new WonDB();

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Ask iOS not to evict our data. Returns whether storage is persistent. */
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}
