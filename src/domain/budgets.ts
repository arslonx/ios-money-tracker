import { expenseByCategory } from './ledger';
import type { Period } from './period';
import type { Budget, Transaction } from './types';

export const WARNING_RATIO = 0.8;

export type BudgetState = 'ok' | 'warning' | 'over';

export interface BudgetStatus {
  limit: number;
  spent: number;
  remaining: number;
  /** spent / limit, unclamped */
  ratio: number;
  state: BudgetState;
}

export function budgetStatus(limit: number, spent: number): BudgetStatus {
  const ratio = limit > 0 ? spent / limit : spent > 0 ? Infinity : 0;
  const state: BudgetState = spent > limit ? 'over' : ratio >= WARNING_RATIO ? 'warning' : 'ok';
  return { limit, spent, remaining: limit - spent, ratio, state };
}

export interface BudgetLine extends BudgetStatus {
  budget: Budget;
}

export function budgetLines(budgets: readonly Budget[], txs: readonly Transaction[], period: Period): {
  overall: BudgetLine | null;
  categories: BudgetLine[];
} {
  const byCat = expenseByCategory(txs, period);
  const totalSpent = [...byCat.values()].reduce((a, b) => a + b, 0);
  let overall: BudgetLine | null = null;
  const categories: BudgetLine[] = [];
  for (const budget of budgets) {
    if (budget.categoryId === null) overall = { budget, ...budgetStatus(budget.amount, totalSpent) };
    else categories.push({ budget, ...budgetStatus(budget.amount, byCat.get(budget.categoryId) ?? 0) });
  }
  const rank: Record<BudgetState, number> = { over: 0, warning: 1, ok: 2 };
  categories.sort((a, b) => rank[a.state] - rank[b.state] || b.ratio - a.ratio);
  return { overall, categories };
}
