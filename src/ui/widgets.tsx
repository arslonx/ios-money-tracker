import { useCallback } from 'react';
import { saveTransaction, deleteTransaction, setMeta } from '../db/repo';
import type { BudgetLine } from '../domain/budgets';
import { formatKRW } from '../domain/money';
import { periodLabel, shiftPeriod, samePeriod, type Period } from '../domain/period';
import type { Suggestion } from '../domain/suggestions';
import type { Category } from '../domain/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { CategoryIcon, Progress } from './bits';
import { haptic } from './haptics';
import { IconChevronLeft, IconChevronRight, IconX } from './icons';
import { useNav } from './nav';

/** One-tap transfer from the main spending account into savings, with undo. */
export function useMoveToSavings() {
  const s = useStore();
  const ui = useUI();
  return useCallback(
    async (amount: number, goalId?: string) => {
      const from = s.accounts.find((a) => a.kind !== 'savings');
      const to = s.accounts.find((a) => a.kind === 'savings');
      if (!from || !to) {
        ui.toast('Add a savings account first');
        return;
      }
      const id = await saveTransaction({ type: 'transfer', amount, date: s.today, accountId: from.id, toAccountId: to.id, note: '', ...(goalId ? { goalId } : {}) });
      haptic();
      ui.toast(`Moved ${formatKRW(amount)} to savings`, { label: 'Undo', run: () => void deleteTransaction(id) });
    },
    [s.accounts, s.today, ui],
  );
}

export function useDismissed(): [Set<string>, (id: string) => void] {
  const s = useStore();
  const list = (s.meta.get('dismissed') as string[] | undefined) ?? [];
  const dismiss = (id: string) => void setMeta('dismissed', [...list.slice(-50), id]);
  return [new Set(list), dismiss];
}

export function SuggestionCard({ suggestion, onDismiss }: { suggestion: Suggestion; onDismiss?: () => void }) {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const move = useMoveToSavings();
  const a = suggestion.action;
  const run = () => {
    if (!a) return;
    if (a.kind === 'moveToSavings') void move(a.amount);
    else if (a.kind === 'addIncome') ui.openEntry({ type: 'income' });
    else if (a.kind === 'openGoal') nav.push({ name: 'goal', id: a.goalId });
    else if (a.kind === 'openCategory')
      nav.push({ name: 'txList', title: s.categoryById.get(a.categoryId)?.name ?? 'Category', filter: { categoryIds: [a.categoryId], from: s.period.start, to: s.period.end } });
  };
  return (
    <div className={`banner ${suggestion.tone}`}>
      <div className="e">{suggestion.icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="t">{suggestion.title}</div>
        <div className="d">{suggestion.detail}</div>
        {a && (
          <div className="acts">
            <button className={`btn small${a.kind === 'moveToSavings' ? '' : ' secondary'}`} onClick={run}>
              {a.label}
            </button>
          </div>
        )}
      </div>
      {onDismiss && (
        <button className="x" aria-label="Dismiss" onClick={onDismiss}>
          <IconX />
        </button>
      )}
    </div>
  );
}

export function BudgetRow({ line, category, onClick }: { line: BudgetLine; category?: Category; onClick?: () => void }) {
  const tag = line.state === 'over' ? <span className="tag red">Over</span> : line.state === 'warning' ? <span className="tag orange">{Math.round(line.ratio * 100)}%</span> : null;
  return (
    <button className="cell with-icon" onClick={onClick} style={{ alignItems: 'center', paddingTop: 10, paddingBottom: 10 }}>
      {category ? <CategoryIcon category={category} /> : <CategoryIcon category={{ icon: '📊', color: '#007AFF' }} />}
      <span className="main">
        <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
          <span className="title ellipsis">{category?.name ?? 'Overall'}</span>
          {tag}
        </span>
        <span style={{ display: 'block', margin: '6px 0 4px' }}>
          <Progress ratio={line.ratio} state={line.state} />
        </span>
        <span className="sub num">
          {line.remaining >= 0 ? `${formatKRW(line.remaining)} left` : `${formatKRW(-line.remaining)} over`} · {formatKRW(line.spent)} of {formatKRW(line.limit)}
        </span>
      </span>
    </button>
  );
}

export function PeriodSwitcher({ period, onChange }: { period: Period; onChange: (p: Period) => void }) {
  const s = useStore();
  const isCurrent = samePeriod(period, s.period);
  return (
    <div className="cal-head">
      <button className="nav-btn" onClick={() => onChange(shiftPeriod(period, -1, s.payday))} aria-label="Previous period">
        <IconChevronLeft />
      </button>
      <button className="headline" onClick={() => onChange(s.period)} style={{ textAlign: 'center' }}>
        {periodLabel(period, Number(s.today.slice(0, 4)))}
        <div className="caption muted" style={{ fontWeight: 400 }}>{isCurrent ? 'This month' : 'Tap for this month'}</div>
      </button>
      <button className="nav-btn" onClick={() => onChange(shiftPeriod(period, 1, s.payday))} disabled={isCurrent} aria-label="Next period">
        <IconChevronRight />
      </button>
    </div>
  );
}
