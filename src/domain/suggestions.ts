import { diffDays, formatShortDate, parseISO } from './dates';
import { expenseInRange, periodTotals, savedAmount } from './ledger';
import { formatKRW, roundDownTo, roundUpTo } from './money';
import { daysLeftAfter, periodLabel, periodOf, previousPeriods, type Period } from './period';
import type { Category, Goal, ID, ISODate, Transaction } from './types';

const HISTORY_PERIODS = 3;
const ANOMALY_RATIO = 1.3;
const ANOMALY_MIN_EXCESS = 20_000;
const NEW_SPEND_MIN = 50_000;
const BUFFER_RATIO = 0.05;
const SUMMARY_DAYS = 7;
const MIN_SUGGESTED_MOVE = 10_000;

/** First day with real income or spending. Loans and transfers don't say anything about habits. */
function firstTxDate(txs: readonly Transaction[]): ISODate | undefined {
  let first: ISODate | undefined;
  for (const t of txs) {
    if (t.type !== 'expense' && t.type !== 'income') continue;
    if (!first || t.date < first) first = t.date;
  }
  return first;
}

/** Past periods that overlap the user's data, with the date data starts within each. */
export function historyPeriods(
  txs: readonly Transaction[],
  period: Period,
  payday: number,
  opts: { fullOnly?: boolean } = {},
): Array<{ period: Period; from: ISODate }> {
  const first = firstTxDate(txs);
  if (!first) return [];
  return previousPeriods(period, HISTORY_PERIODS, payday)
    .filter((p) => (opts.fullOnly ? first <= p.start : first <= p.end))
    .map((p) => ({ period: p, from: first > p.start ? first : p.start }));
}

export interface SpendForecast {
  dailyAvg: number;
  expectedRemaining: number;
  basis: 'history' | 'pace' | 'none';
}

export function forecastRemainingSpend(txs: readonly Transaction[], period: Period, today: ISODate, payday: number): SpendForecast {
  const daysLeft = daysLeftAfter(today, period);
  const hist = historyPeriods(txs, period, payday);
  let dailyAvg = 0;
  let basis: SpendForecast['basis'] = 'none';
  if (hist.length > 0) {
    let total = 0;
    let days = 0;
    for (const h of hist) {
      total += expenseInRange(txs, h.from, h.period.end);
      days += diffDays(h.from, h.period.end) + 1;
    }
    dailyAvg = days > 0 ? total / days : 0;
    basis = 'history';
  } else {
    const elapsed = diffDays(period.start, today) + 1;
    const spent = expenseInRange(txs, period.start, today);
    if (spent > 0 && elapsed > 0) {
      dailyAvg = spent / elapsed;
      basis = 'pace';
    }
  }
  return { dailyAvg, expectedRemaining: Math.round(dailyAvg * daysLeft), basis };
}

export interface SafeToSave {
  amount: number;
  income: number;
  spent: number;
  saved: number;
  /** Net lent out this month (≤ 0). */
  lent: number;
  expectedRemaining: number;
  buffer: number;
  basis: SpendForecast['basis'];
}

/** income − spent − already saved (never below 0) − expected remaining spending − 5% buffer, rounded down to ₩1,000. */
export function safeToSave(
  txs: readonly Transaction[],
  period: Period,
  today: ISODate,
  payday: number,
  savingsIds: ReadonlySet<ID>,
): SafeToSave {
  const totals = periodTotals(txs, period, savingsIds);
  const forecast = forecastRemainingSpend(txs, period, today, payday);
  const buffer = roundUpTo(totals.income * BUFFER_RATIO, 1000);
  // Money taken back out of savings isn't new money to save again.
  const saved = Math.max(0, totals.saved);
  // Money lent out isn't there to save; borrowed money has to go back, so it never counts as spare.
  const lent = Math.min(0, totals.debt);
  const raw = totals.income - totals.expense - saved + lent - forecast.expectedRemaining - buffer;
  return {
    amount: roundDownTo(raw, 1000),
    income: totals.income,
    spent: totals.expense,
    saved,
    lent,
    expectedRemaining: forecast.expectedRemaining,
    buffer,
    basis: forecast.basis,
  };
}

export interface CategoryAnomaly {
  categoryId: ID;
  spent: number;
  /** Average spent by the same day of past periods. */
  usual: number;
}

/** Categories where spending so far is well above what past periods had reached by the same day. */
export function categoryAnomalies(txs: readonly Transaction[], period: Period, today: ISODate, payday: number): CategoryAnomaly[] {
  const hist = historyPeriods(txs, period, payday, { fullOnly: true });
  if (hist.length === 0) return [];
  const dayIdx = diffDays(period.start, today);

  const current = new Map<ID, number>();
  const usualSum = new Map<ID, number>();
  for (const tx of txs) {
    if (tx.type !== 'expense' || !tx.categoryId) continue;
    if (tx.date >= period.start && tx.date <= today) current.set(tx.categoryId, (current.get(tx.categoryId) ?? 0) + tx.amount);
  }
  for (const { period: p } of hist) {
    const cutoffDay = Math.min(dayIdx, diffDays(p.start, p.end));
    for (const tx of txs) {
      if (tx.type !== 'expense' || !tx.categoryId || tx.date < p.start) continue;
      if (diffDays(p.start, tx.date) > cutoffDay) continue;
      usualSum.set(tx.categoryId, (usualSum.get(tx.categoryId) ?? 0) + tx.amount);
    }
  }

  const out: CategoryAnomaly[] = [];
  for (const [categoryId, spent] of current) {
    const usual = Math.round((usualSum.get(categoryId) ?? 0) / hist.length);
    const flagged =
      usual > 0
        ? spent >= usual * ANOMALY_RATIO && spent - usual >= ANOMALY_MIN_EXCESS
        : hist.length >= 2 && spent >= NEW_SPEND_MIN;
    if (flagged) out.push({ categoryId, spent, usual });
  }
  return out.sort((a, b) => b.spent - b.usual - (a.spent - a.usual));
}

export function goalSaved(goalId: ID, txs: readonly Transaction[], savingsIds: ReadonlySet<ID>, from?: ISODate, to?: ISODate): number {
  let s = 0;
  for (const tx of txs) {
    if (tx.goalId !== goalId) continue;
    if ((from && tx.date < from) || (to && tx.date > to)) continue;
    s += savedAmount(tx, savingsIds);
  }
  return s;
}

function periodsBetween(a: Period, b: Period): number {
  const pa = parseISO(a.start);
  const pb = parseISO(b.start);
  return pb.y * 12 + pb.m - (pa.y * 12 + pa.m);
}

export interface GoalPlan {
  saved: number;
  remaining: number;
  /** 0..1 */
  progress: number;
  done: boolean;
  overdue: boolean;
  /** Periods left including the current one; undefined without a deadline. */
  periodsLeft?: number;
  /** Needed per budget month to hit the deadline. */
  perPeriod?: number;
  /** Average per-period contribution recently, or null if there's no history yet. */
  recentPace: number | null;
  /** true/false when it can be judged, null when there isn't enough data. */
  onTrack: boolean | null;
  /** Periods until done at recentPace. */
  etaPeriods: number | null;
}

export function goalPlan(goal: Goal, txs: readonly Transaction[], savingsIds: ReadonlySet<ID>, today: ISODate, payday: number): GoalPlan {
  const saved = Math.max(0, goalSaved(goal.id, txs, savingsIds));
  const remaining = Math.max(0, goal.target - saved);
  const done = remaining === 0;
  const current = periodOf(today, payday);

  const createdDate = new Date(goal.createdAt);
  const createdISO = `${createdDate.getFullYear()}-${String(createdDate.getMonth() + 1).padStart(2, '0')}-${String(createdDate.getDate()).padStart(2, '0')}`;
  const firstContribution = txs.filter((t) => t.goalId === goal.id).reduce<ISODate | undefined>((m, t) => (!m || t.date < m ? t.date : m), undefined);
  const since = firstContribution && firstContribution < createdISO ? firstContribution : createdISO;

  const completed = previousPeriods(current, HISTORY_PERIODS, payday).filter((p) => p.end >= since);
  let recentPace: number | null = null;
  if (completed.length > 0) {
    recentPace = Math.round(completed.reduce((s, p) => s + goalSaved(goal.id, txs, savingsIds, p.start, p.end), 0) / completed.length);
  } else {
    const thisPeriod = goalSaved(goal.id, txs, savingsIds, current.start, current.end);
    if (thisPeriod > 0) recentPace = thisPeriod;
  }

  const plan: GoalPlan = {
    saved,
    remaining,
    progress: goal.target > 0 ? Math.min(1, saved / goal.target) : 0,
    done,
    overdue: false,
    recentPace,
    onTrack: done ? true : null,
    etaPeriods: !done && recentPace && recentPace > 0 ? Math.ceil(remaining / recentPace) : done ? 0 : null,
  };

  if (goal.deadline && !done) {
    if (goal.deadline < today) {
      plan.overdue = true;
      plan.periodsLeft = 0;
      plan.onTrack = false;
    } else {
      const periodsLeft = periodsBetween(current, periodOf(goal.deadline, payday)) + 1;
      plan.periodsLeft = periodsLeft;
      plan.perPeriod = roundUpTo(Math.ceil(remaining / periodsLeft), 1000);
      if (recentPace !== null) plan.onTrack = recentPace >= plan.perPeriod;
    }
  }
  return plan;
}

export interface LeftoverSummary {
  period: Period;
  income: number;
  expense: number;
  saved: number;
  leftover: number;
}

/** Last period's leftover, shown during the first days of a new period. */
export function lastPeriodSummary(
  txs: readonly Transaction[],
  today: ISODate,
  payday: number,
  savingsIds: ReadonlySet<ID>,
): LeftoverSummary | null {
  const current = periodOf(today, payday);
  if (diffDays(current.start, today) >= SUMMARY_DAYS) return null;
  const prev = previousPeriods(current, 1, payday)[0]!;
  const t = periodTotals(txs, prev, savingsIds);
  if (t.income === 0 && t.expense === 0) return null;
  return { period: prev, income: t.income, expense: t.expense, saved: t.saved, leftover: t.left };
}

export type SuggestionAction =
  | { kind: 'moveToSavings'; amount: number; label: string }
  | { kind: 'openGoal'; goalId: ID; label: string }
  | { kind: 'openCategory'; categoryId: ID; label: string }
  | { kind: 'addIncome'; label: string };

export interface Suggestion {
  id: string;
  tone: 'positive' | 'neutral' | 'caution';
  icon: string;
  title: string;
  detail: string;
  action?: SuggestionAction;
}

export interface SuggestionInput {
  txs: readonly Transaction[];
  categories: readonly Category[];
  goals: readonly Goal[];
  savingsIds: ReadonlySet<ID>;
  today: ISODate;
  payday: number;
  dismissed?: ReadonlySet<string>;
}

export function buildSuggestions(input: SuggestionInput): Suggestion[] {
  const { txs, categories, goals, savingsIds, today, payday } = input;
  const period = periodOf(today, payday);
  const out: Suggestion[] = [];
  const catName = (id: ID) => categories.find((c) => c.id === id)?.name ?? 'Other';
  const year = parseISO(today).y;

  const summary = lastPeriodSummary(txs, today, payday, savingsIds);
  if (summary && summary.leftover >= MIN_SUGGESTED_MOVE) {
    const amount = roundDownTo(summary.leftover, 1000);
    out.push({
      id: `leftover:${summary.period.start}`,
      tone: 'positive',
      icon: '🎉',
      title: `${formatKRW(summary.leftover)} left over from ${periodLabel(summary.period, year)}`,
      detail: `Income ${formatKRW(summary.income)}, spent ${formatKRW(summary.expense)}, saved ${formatKRW(summary.saved)}.`,
      action: { kind: 'moveToSavings', amount, label: `Move ${formatKRW(amount)} to savings` },
    });
  }

  if (txs.length > 0) {
    const safe = safeToSave(txs, period, today, payday, savingsIds);
    if (safe.income === 0) {
      out.push({
        id: `noincome:${period.start}`,
        tone: 'neutral',
        icon: '💡',
        title: 'Add this month’s income',
        detail: 'Log your salary to see how much is safe to save.',
        action: { kind: 'addIncome', label: 'Add income' },
      });
    } else if (safe.amount >= MIN_SUGGESTED_MOVE) {
      const basis =
        safe.basis === 'history' ? 'based on your past months' : safe.basis === 'pace' ? 'based on your spending so far' : 'so far';
      out.push({
        id: `safe:${period.start}`,
        tone: 'positive',
        icon: '💰',
        title: `Safe to save: ${formatKRW(safe.amount)}`,
        detail:
          safe.expectedRemaining > 0
            ? `After ${formatKRW(safe.expectedRemaining)} expected spending until ${formatShortDate(period.end)} (${basis}) and a small buffer.`
            : 'What’s left of this month’s income, minus a small buffer.',
        action: { kind: 'moveToSavings', amount: safe.amount, label: `Move ${formatKRW(safe.amount)} to savings` },
      });
    }
  }

  for (const a of categoryAnomalies(txs, period, today, payday).slice(0, 2)) {
    out.push({
      id: `anomaly:${period.start}:${a.categoryId}`,
      tone: 'caution',
      icon: '📈',
      title: `${catName(a.categoryId)} is higher than usual`,
      detail:
        a.usual > 0
          ? `${formatKRW(a.spent)} so far — you usually spend about ${formatKRW(a.usual)} by this point.`
          : `${formatKRW(a.spent)} so far — usually very little goes here.`,
      action: { kind: 'openCategory', categoryId: a.categoryId, label: 'See transactions' },
    });
  }

  for (const goal of goals) {
    if (goal.archivedAt) continue;
    const plan = goalPlan(goal, txs, savingsIds, today, payday);
    if (plan.done || !goal.deadline) continue;
    const by = formatShortDate(goal.deadline, parseISO(goal.deadline).y !== year);
    if (plan.overdue) continue;
    if (plan.onTrack === false) {
      out.push({
        id: `goal:${goal.id}:${period.start}`,
        tone: 'neutral',
        icon: '🎯',
        title: `To reach ${goal.name} by ${by}, save ${formatKRW(plan.perPeriod!)} a month`,
        detail: `Recently about ${formatKRW(plan.recentPace ?? 0)} a month. ${formatKRW(plan.remaining)} to go.`,
        action: { kind: 'openGoal', goalId: goal.id, label: 'View goal' },
      });
    } else if (plan.onTrack === true) {
      out.push({
        id: `goal:${goal.id}:${period.start}`,
        tone: 'positive',
        icon: '✅',
        title: `On track for ${goal.name}`,
        detail: `${formatKRW(plan.perPeriod!)} a month gets you there by ${by}.`,
        action: { kind: 'openGoal', goalId: goal.id, label: 'View goal' },
      });
    } else {
      out.push({
        id: `goal:${goal.id}:${period.start}`,
        tone: 'neutral',
        icon: '🎯',
        title: `To reach ${goal.name} by ${by}, save ${formatKRW(plan.perPeriod!)} a month`,
        detail: `${formatKRW(plan.remaining)} to go over ${plan.periodsLeft} month${plan.periodsLeft === 1 ? '' : 's'}.`,
        action: { kind: 'openGoal', goalId: goal.id, label: 'View goal' },
      });
    }
  }

  return input.dismissed ? out.filter((s) => !input.dismissed!.has(s.id)) : out;
}
