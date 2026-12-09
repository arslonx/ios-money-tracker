import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db } from '../db/db';
import { todayISO } from '../domain/dates';
import { accountBalances, savingsAccountIds } from '../domain/ledger';
import { DEFAULT_PAYDAY, periodOf, type Period } from '../domain/period';
import type { Account, AppData, Budget, Category, Debt, Goal, ID, ISODate, Transaction } from '../domain/types';

export interface Store {
  accounts: Account[];
  categories: Category[];
  expenseCategories: Category[];
  incomeCategories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  debts: Debt[];
  meta: Map<string, unknown>;
  payday: number;
  today: ISODate;
  period: Period;
  balances: Map<ID, number>;
  savingsIds: Set<ID>;
  accountById: Map<ID, Account>;
  categoryById: Map<ID, Category>;
  goalById: Map<ID, Goal>;
  debtById: Map<ID, Debt>;
}

const StoreContext = createContext<Store | null>(null);

function useToday(): ISODate {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const refresh = () => setToday(todayISO());
    document.addEventListener('visibilitychange', refresh);
    const t = setInterval(refresh, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      clearInterval(t);
    };
  }, []);
  return today;
}

export function StoreProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const raw = useLiveQuery<AppData>(
    () =>
      db.transaction('r', [db.accounts, db.categories, db.transactions, db.budgets, db.goals, db.debts, db.meta], async () => ({
        accounts: await db.accounts.orderBy('order').toArray(),
        categories: await db.categories.orderBy('order').toArray(),
        transactions: await db.transactions.toArray(),
        budgets: await db.budgets.toArray(),
        goals: await db.goals.toArray(),
        debts: await db.debts.toArray(),
        meta: await db.meta.toArray(),
      })),
    [],
  );
  const today = useToday();

  const store = useMemo<Store | null>(() => {
    if (!raw) return null;
    const meta = new Map(raw.meta.map((m) => [m.key, m.value]));
    const payday = typeof meta.get('payday') === 'number' ? (meta.get('payday') as number) : DEFAULT_PAYDAY;
    return {
      ...raw,
      expenseCategories: raw.categories.filter((c) => c.kind === 'expense'),
      incomeCategories: raw.categories.filter((c) => c.kind === 'income'),
      meta,
      payday,
      today,
      period: periodOf(today, payday),
      balances: accountBalances(raw.accounts, raw.transactions),
      savingsIds: savingsAccountIds(raw.accounts),
      accountById: new Map(raw.accounts.map((a) => [a.id, a])),
      categoryById: new Map(raw.categories.map((c) => [c.id, c])),
      goalById: new Map(raw.goals.map((g) => [g.id, g])),
      debtById: new Map(raw.debts.map((d) => [d.id, d])),
    };
  }, [raw, today]);

  if (!store) return <>{fallback}</>;
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}

/** Searchable text for a transaction: category, account and person names. */
export function txSearchText(s: Store, tx: Transaction): string {
  const parts = [
    tx.categoryId ? s.categoryById.get(tx.categoryId)?.name : '',
    s.accountById.get(tx.accountId)?.name,
    tx.toAccountId ? s.accountById.get(tx.toAccountId)?.name : '',
    tx.goalId ? s.goalById.get(tx.goalId)?.name : '',
    tx.debtId ? s.debtById.get(tx.debtId)?.person : '',
    tx.type,
  ];
  return parts.filter(Boolean).join(' ');
}
