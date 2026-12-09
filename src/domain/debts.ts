import type { Debt, ID, Transaction } from './types';

export interface DebtLine {
  debt: Debt;
  /** Total lent (or borrowed). */
  principal: number;
  /** Total paid back so far. */
  paid: number;
  /** principal - paid, or 0 when manually settled. */
  outstanding: number;
  settled: boolean;
  lastDate?: string;
}

export function debtLine(debt: Debt, txs: readonly Transaction[]): DebtLine {
  let principal = 0;
  let paid = 0;
  let lastDate: string | undefined;
  for (const tx of txs) {
    if (tx.type !== 'debt' || tx.debtId !== debt.id) continue;
    if (tx.debtAction === 'lend' || tx.debtAction === 'borrow') principal += tx.amount;
    else paid += tx.amount;
    if (!lastDate || tx.date > lastDate) lastDate = tx.date;
  }
  const raw = Math.max(0, principal - paid);
  const settled = debt.settledAt !== undefined || (principal > 0 && raw === 0);
  return { debt, principal, paid, outstanding: debt.settledAt !== undefined ? 0 : raw, settled, lastDate };
}

export function debtSummary(debts: readonly Debt[], txs: readonly Transaction[]) {
  const lines = debts.map((d) => debtLine(d, txs));
  let owedToMe = 0;
  let iOwe = 0;
  for (const l of lines) {
    if (l.debt.direction === 'lent') owedToMe += l.outstanding;
    else iOwe += l.outstanding;
  }
  lines.sort((a, b) => Number(a.settled) - Number(b.settled) || b.outstanding - a.outstanding);
  return { lines, owedToMe, iOwe };
}

/** The open debt for this person and direction, so "lend more" adds to the same record. */
export function findOpenDebt(debts: readonly Debt[], txs: readonly Transaction[], person: string, direction: Debt['direction']): Debt | undefined {
  const key = person.trim().toLowerCase();
  return debts.find(
    (d) => d.direction === direction && d.person.trim().toLowerCase() === key && !debtLine(d, txs).settled,
  );
}

export function knownPeople(debts: readonly Debt[]): string[] {
  const seen = new Map<string, string>();
  for (const d of [...debts].sort((a, b) => b.createdAt - a.createdAt)) {
    const k = d.person.trim().toLowerCase();
    if (!seen.has(k)) seen.set(k, d.person.trim());
  }
  return [...seen.values()];
}

export function debtTransactions(debtId: ID, txs: readonly Transaction[]): Transaction[] {
  return txs.filter((t) => t.type === 'debt' && t.debtId === debtId);
}
