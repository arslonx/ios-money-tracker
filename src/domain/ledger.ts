import { inPeriod, type Period } from './period';
import type { Account, DebtAction, ID, ISODate, Transaction, TxType } from './types';

const DEBT_SIGN: Record<DebtAction, 1 | -1> = { lend: -1, repay: -1, borrow: 1, collect: 1 };

/** Balance changes a transaction causes, as [accountId, delta] pairs. */
export function accountEffects(tx: Transaction): Array<[ID, number]> {
  switch (tx.type) {
    case 'expense':
      return [[tx.accountId, -tx.amount]];
    case 'income':
      return [[tx.accountId, tx.amount]];
    case 'transfer':
      return tx.toAccountId ? [[tx.accountId, -tx.amount], [tx.toAccountId, tx.amount]] : [];
    case 'debt':
      return tx.debtAction ? [[tx.accountId, DEBT_SIGN[tx.debtAction] * tx.amount]] : [];
  }
}

export function accountBalances(accounts: readonly Account[], txs: readonly Transaction[], upTo?: ISODate): Map<ID, number> {
  const balances = new Map<ID, number>(accounts.map((a) => [a.id, a.openingBalance]));
  const since = new Map<ID, ISODate>();
  for (const a of accounts) if (a.openingDate) since.set(a.id, a.openingDate);
  for (const tx of txs) {
    if (upTo && tx.date > upTo) continue;
    for (const [id, delta] of accountEffects(tx)) {
      if (!balances.has(id)) continue;
      // Already included in the starting balance.
      const from = since.get(id);
      if (from && tx.date < from) continue;
      balances.set(id, balances.get(id)! + delta);
    }
  }
  return balances;
}

/** Money you can spend: every account except savings accounts. */
export function spendableBalance(accounts: readonly Account[], balances: ReadonlyMap<ID, number>): number {
  let total = 0;
  for (const a of accounts) if (a.kind !== 'savings') total += balances.get(a.id) ?? 0;
  return total;
}

export function savingsAccountIds(accounts: readonly Account[]): Set<ID> {
  return new Set(accounts.filter((a) => a.kind === 'savings').map((a) => a.id));
}

/** Net money moved into savings accounts from non-savings accounts (withdrawals subtract). */
export function savedAmount(tx: Transaction, savingsIds: ReadonlySet<ID>): number {
  if (tx.type !== 'transfer' || !tx.toAccountId) return 0;
  const fromSavings = savingsIds.has(tx.accountId);
  const toSavings = savingsIds.has(tx.toAccountId);
  if (toSavings && !fromSavings) return tx.amount;
  if (fromSavings && !toSavings) return -tx.amount;
  return 0;
}

export interface OutflowLimit {
  limit: number;
  /** What runs out first: the account's balance or the money assigned to a goal. */
  source: 'account' | 'goal';
}

/**
 * Money can't leave an account (or a savings goal) that doesn't have it. Applies to every
 * transfer, and to any outflow from a savings account. Expenses from spending accounts stay
 * unlimited because not every income gets logged. Returns null when no limit applies.
 */
export function outflowLimit(
  entry: Pick<Transaction, 'type' | 'accountId' | 'toAccountId' | 'goalId' | 'debtAction'>,
  accounts: readonly Account[],
  txs: readonly Transaction[],
  savingsIds: ReadonlySet<ID>,
  excludeId?: ID,
): OutflowLimit | null {
  const outflow = entry.type === 'expense' || entry.type === 'transfer' || (entry.type === 'debt' && (entry.debtAction === 'lend' || entry.debtAction === 'repay'));
  if (!outflow || (entry.type !== 'transfer' && !savingsIds.has(entry.accountId))) return null;
  const others = excludeId ? txs.filter((t) => t.id !== excludeId) : txs;
  const balance = Math.max(0, accountBalances(accounts, others).get(entry.accountId) ?? 0);
  const goalWithdrawal = entry.type === 'transfer' && entry.goalId && savingsIds.has(entry.accountId) && entry.toAccountId && !savingsIds.has(entry.toAccountId);
  if (goalWithdrawal) {
    let goal = 0;
    for (const t of others) if (t.goalId === entry.goalId) goal += savedAmount(t, savingsIds);
    goal = Math.max(0, goal);
    if (goal < balance) return { limit: goal, source: 'goal' };
  }
  return { limit: balance, source: 'account' };
}

export interface PeriodTotals {
  income: number;
  expense: number;
  /** Net moved into savings during the period. */
  saved: number;
  /** Net money in from lending/borrowing on spending accounts: borrowed + paid back − lent − repaid. */
  debt: number;
  /** income - expense - saved + debt: what's still free to use. */
  left: number;
}

export function periodTotals(txs: readonly Transaction[], period: Period, savingsIds: ReadonlySet<ID>): PeriodTotals {
  let income = 0;
  let expense = 0;
  let saved = 0;
  let debt = 0;
  for (const tx of txs) {
    if (!inPeriod(tx.date, period)) continue;
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'expense') expense += tx.amount;
    else if (tx.type === 'debt') {
      // Lending from savings moves savings money, not this month's spending money.
      if (tx.debtAction && !savingsIds.has(tx.accountId)) debt += DEBT_SIGN[tx.debtAction] * tx.amount;
    } else saved += savedAmount(tx, savingsIds);
  }
  return { income, expense, saved, debt, left: income - expense - saved + debt };
}

export function expenseByCategory(txs: readonly Transaction[], period: Period): Map<ID, number> {
  const out = new Map<ID, number>();
  for (const tx of txs) {
    if (tx.type !== 'expense' || !inPeriod(tx.date, period)) continue;
    const key = tx.categoryId ?? '';
    out.set(key, (out.get(key) ?? 0) + tx.amount);
  }
  return out;
}

export function expenseInRange(txs: readonly Transaction[], from: ISODate, to: ISODate, categoryId?: ID): number {
  let s = 0;
  for (const tx of txs) {
    if (tx.type !== 'expense' || tx.date < from || tx.date > to) continue;
    if (categoryId !== undefined && tx.categoryId !== categoryId) continue;
    s += tx.amount;
  }
  return s;
}

export function dailyExpenseTotals(txs: readonly Transaction[], from: ISODate, to: ISODate): Map<ISODate, number> {
  const out = new Map<ISODate, number>();
  for (const tx of txs) {
    if (tx.type !== 'expense' || tx.date < from || tx.date > to) continue;
    out.set(tx.date, (out.get(tx.date) ?? 0) + tx.amount);
  }
  return out;
}

/** Newest first; same-day entries by creation time. */
export function sortTxDesc(a: Transaction, b: Transaction): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return b.createdAt - a.createdAt;
}

export function groupByDay(txs: readonly Transaction[]): Array<{ date: ISODate; items: Transaction[]; expense: number; income: number }> {
  const groups = new Map<ISODate, Transaction[]>();
  for (const tx of [...txs].sort(sortTxDesc)) {
    const list = groups.get(tx.date);
    if (list) list.push(tx);
    else groups.set(tx.date, [tx]);
  }
  return [...groups].map(([date, items]) => ({
    date,
    items,
    expense: items.reduce((s, t) => s + (t.type === 'expense' ? t.amount : 0), 0),
    income: items.reduce((s, t) => s + (t.type === 'income' ? t.amount : 0), 0),
  }));
}

export interface TxFilter {
  text?: string;
  types?: TxType[];
  categoryIds?: ID[];
  accountIds?: ID[];
  from?: ISODate;
  to?: ISODate;
  minAmount?: number;
  maxAmount?: number;
}

export function isFilterActive(f: TxFilter): boolean {
  return Boolean(
    f.types?.length || f.categoryIds?.length || f.accountIds?.length || f.from || f.to ||
      f.minAmount !== undefined || f.maxAmount !== undefined,
  );
}

/** `lookupText` supplies searchable names (category, account, person) for a transaction. */
export function filterTransactions(
  txs: readonly Transaction[],
  f: TxFilter,
  lookupText: (tx: Transaction) => string = () => '',
): Transaction[] {
  const q = f.text?.trim().toLowerCase();
  return txs.filter((tx) => {
    if (f.types?.length && !f.types.includes(tx.type)) return false;
    if (f.categoryIds?.length && !(tx.categoryId && f.categoryIds.includes(tx.categoryId))) return false;
    if (f.accountIds?.length && !f.accountIds.includes(tx.accountId) && !(tx.toAccountId && f.accountIds.includes(tx.toAccountId)))
      return false;
    if (f.from && tx.date < f.from) return false;
    if (f.to && tx.date > f.to) return false;
    if (f.minAmount !== undefined && tx.amount < f.minAmount) return false;
    if (f.maxAmount !== undefined && tx.amount > f.maxAmount) return false;
    if (q && !`${tx.note ?? ''} ${lookupText(tx)}`.toLowerCase().includes(q)) return false;
    return true;
  });
}
