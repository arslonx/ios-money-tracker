export type ID = string;
/** Local calendar date, `YYYY-MM-DD`. */
export type ISODate = string;

export type AccountKind = 'card' | 'savings' | 'cash' | 'other';
export type CategoryKind = 'expense' | 'income';
export type TxType = 'expense' | 'income' | 'transfer' | 'debt';
/** lend/repay take money out of the account; borrow/collect bring it in. */
export type DebtAction = 'lend' | 'borrow' | 'collect' | 'repay';
export type DebtDirection = 'lent' | 'borrowed';

export interface Account {
  id: ID;
  name: string;
  kind: AccountKind;
  /** KRW, integer. May be negative (e.g. credit). */
  openingBalance: number;
  /**
   * The day openingBalance was read (e.g. from the bank app). Entries dated earlier are already
   * part of it, so they don't change the balance again. They still count for lending and stats.
   */
  openingDate?: ISODate;
  order: number;
  createdAt: number;
}

export interface Category {
  id: ID;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  order: number;
}

export interface Transaction {
  id: ID;
  type: TxType;
  /** KRW, positive integer. Direction comes from `type` / `debtAction`. */
  amount: number;
  date: ISODate;
  accountId: ID;
  toAccountId?: ID;
  categoryId?: ID;
  goalId?: ID;
  debtId?: ID;
  debtAction?: DebtAction;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface Budget {
  id: ID;
  /** null = overall monthly budget */
  categoryId: ID | null;
  amount: number;
}

export interface Goal {
  id: ID;
  name: string;
  target: number;
  deadline?: ISODate;
  icon: string;
  color: string;
  createdAt: number;
  archivedAt?: number;
}

export interface Debt {
  id: ID;
  person: string;
  direction: DebtDirection;
  dueDate?: ISODate;
  note: string;
  createdAt: number;
  /** Manually closed (e.g. forgiven); outstanding is treated as 0. */
  settledAt?: number;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

export interface AppData {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  debts: Debt[];
  meta: MetaEntry[];
}
