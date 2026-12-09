import { isISODate } from './dates';
import { isValidAmount } from './money';
import type { Account, AppData, Budget, Category, Debt, Goal, MetaEntry, Transaction } from './types';

export const BACKUP_APP = 'won-tracker';
export const BACKUP_VERSION = 1;
export const BACKUP_REMIND_DAYS = 30;

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: AppData;
}

export function buildBackup(data: AppData, now = new Date()): BackupFile {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `won-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNonEmpty = (v: unknown): v is string => isStr(v) && v.trim().length > 0;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const optional = (v: unknown, check: (x: unknown) => boolean) => v === undefined || check(v);

const ACCOUNT_KINDS = ['card', 'savings', 'cash', 'other'];
const TX_TYPES = ['expense', 'income', 'transfer', 'debt'];
const DEBT_ACTIONS = ['lend', 'borrow', 'collect', 'repay'];

function checkAccount(a: unknown): a is Account {
  return isObj(a) && isNonEmpty(a.id) && isNonEmpty(a.name) && ACCOUNT_KINDS.includes(a.kind as string) && isInt(a.openingBalance) && optional(a.openingDate, isISODate) && isNum(a.order) && isNum(a.createdAt);
}
function checkCategory(c: unknown): c is Category {
  return isObj(c) && isNonEmpty(c.id) && isNonEmpty(c.name) && (c.kind === 'expense' || c.kind === 'income') && isStr(c.icon) && isStr(c.color) && isNum(c.order);
}
function checkTx(t: unknown): t is Transaction {
  return (
    isObj(t) && isNonEmpty(t.id) && TX_TYPES.includes(t.type as string) && isValidAmount(t.amount) && isISODate(t.date) &&
    isNonEmpty(t.accountId) && optional(t.toAccountId, isStr) && optional(t.categoryId, isStr) && optional(t.goalId, isStr) &&
    optional(t.debtId, isStr) && optional(t.debtAction, (x) => DEBT_ACTIONS.includes(x as string)) && optional(t.note, isStr) &&
    isNum(t.createdAt) && isNum(t.updatedAt)
  );
}
function checkBudget(b: unknown): b is Budget {
  return isObj(b) && isNonEmpty(b.id) && (b.categoryId === null || isNonEmpty(b.categoryId)) && isValidAmount(b.amount);
}
function checkGoal(g: unknown): g is Goal {
  return isObj(g) && isNonEmpty(g.id) && isNonEmpty(g.name) && isValidAmount(g.target) && optional(g.deadline, isISODate) && isStr(g.icon) && isStr(g.color) && isNum(g.createdAt) && optional(g.archivedAt, isNum);
}
function checkDebt(d: unknown): d is Debt {
  return isObj(d) && isNonEmpty(d.id) && isNonEmpty(d.person) && (d.direction === 'lent' || d.direction === 'borrowed') && optional(d.dueDate, isISODate) && isStr(d.note) && isNum(d.createdAt) && optional(d.settledAt, isNum);
}
function checkMeta(m: unknown): m is MetaEntry {
  return isObj(m) && isNonEmpty(m.key);
}

export type ValidationResult = { ok: true; backup: BackupFile } | { ok: false; errors: string[] };

export function validateBackup(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObj(raw) || raw.app !== BACKUP_APP) return { ok: false, errors: ['This isn’t a Won backup file.'] };
  if (!isInt(raw.version) || raw.version > BACKUP_VERSION) errors.push('This backup was made by a newer version of the app.');
  if (!isObj(raw.data)) return { ok: false, errors: [...errors, 'The backup has no data.'] };

  const d = raw.data;
  const tables: Array<[keyof AppData, (x: unknown) => boolean]> = [
    ['accounts', checkAccount], ['categories', checkCategory], ['transactions', checkTx],
    ['budgets', checkBudget], ['goals', checkGoal], ['debts', checkDebt], ['meta', checkMeta],
  ];
  for (const [name, check] of tables) {
    const rows = d[name];
    if (!Array.isArray(rows)) {
      errors.push(`Missing “${name}”.`);
      continue;
    }
    const bad = rows.findIndex((r) => !check(r));
    if (bad >= 0) errors.push(`Invalid entry in “${name}” (row ${bad + 1}).`);
    const ids = rows.map((r) => (isObj(r) ? (name === 'meta' ? r.key : r.id) : undefined));
    if (new Set(ids).size !== ids.length) errors.push(`Duplicate IDs in “${name}”.`);
  }
  if (errors.length) return { ok: false, errors };

  const data = d as unknown as AppData;
  // Older versions saved entries without a note field; restore them with an empty note.
  data.transactions = data.transactions.map((t) => (typeof t.note === 'string' ? t : { ...t, note: '' }));
  const accountIds = new Set(data.accounts.map((a) => a.id));
  const categoryIds = new Set(data.categories.map((c) => c.id));
  const debtIds = new Set(data.debts.map((x) => x.id));
  for (const t of data.transactions) {
    if (!accountIds.has(t.accountId) || (t.toAccountId && !accountIds.has(t.toAccountId))) {
      errors.push(`A transaction on ${t.date} points to a missing account.`);
      break;
    }
    if (t.type === 'transfer' && !t.toAccountId) {
      errors.push(`A transfer on ${t.date} has no destination account.`);
      break;
    }
    if (t.type === 'debt' && (!t.debtId || !debtIds.has(t.debtId) || !t.debtAction)) {
      errors.push(`A lend/borrow entry on ${t.date} is incomplete.`);
      break;
    }
    if (t.categoryId && !categoryIds.has(t.categoryId)) {
      errors.push(`A transaction on ${t.date} points to a missing category.`);
      break;
    }
  }
  if (data.accounts.length === 0) errors.push('The backup has no accounts.');
  return errors.length ? { ok: false, errors } : { ok: true, backup: raw as unknown as BackupFile };
}

export function backupSummary(data: AppData) {
  const dates = data.transactions.map((t) => t.date).sort();
  return {
    transactions: data.transactions.length,
    accounts: data.accounts.length,
    categories: data.categories.length,
    goals: data.goals.length,
    debts: data.debts.length,
    from: dates[0],
    to: dates[dates.length - 1],
  };
}

/** Remind when there's data and no backup in the last 30 days (or ever, once data is 30+ days old). */
export function needsBackupReminder(lastBackupAt: number | undefined, firstDataAt: number | undefined, now = Date.now()): boolean {
  if (firstDataAt === undefined) return false;
  const ref = lastBackupAt ?? firstDataAt;
  return now - ref >= BACKUP_REMIND_DAYS * 86_400_000;
}
