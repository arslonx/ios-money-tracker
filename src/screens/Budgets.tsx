import { useMemo } from 'react';
import { setBudget } from '../db/repo';
import { budgetLines } from '../domain/budgets';
import { expenseByCategory } from '../domain/ledger';
import { formatKRW } from '../domain/money';
import { periodLabel } from '../domain/period';
import type { ID } from '../domain/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { CategoryIcon, Chevron, Section } from '../ui/bits';
import { Page } from '../ui/Page';
import { BudgetRow } from '../ui/widgets';

export function Budgets() {
  const s = useStore();
  const ui = useUI();
  const lines = useMemo(() => budgetLines(s.budgets, s.transactions, s.period), [s.budgets, s.transactions, s.period]);
  const spentBy = useMemo(() => expenseByCategory(s.transactions, s.period), [s.transactions, s.period]);
  const budgeted = new Set(s.budgets.map((b) => b.categoryId));
  const sumCat = lines.categories.reduce((a, l) => a + l.limit, 0);

  const edit = async (categoryId: ID | null, name: string) => {
    const current = s.budgets.find((b) => b.categoryId === categoryId);
    const v = await ui.promptAmount({
      title: `${name} budget`,
      initial: current?.amount,
      clearLabel: current ? 'Remove' : undefined,
      hint: 'Monthly limit for each budget month.',
    });
    if (v === undefined) return;
    await setBudget(categoryId, v);
  };

  const overall = lines.overall;
  const totalSpent = [...spentBy.values()].reduce((a, b) => a + b, 0);

  return (
    <Page title="Budgets" noTabbar>
      <p className="subhead muted" style={{ padding: '0 4px 16px' }}>
        {periodLabel(s.period)}. You’ll see a warning at 80%.
      </p>
      <Section header="Overall" footer={sumCat > 0 ? `Category budgets add up to ${formatKRW(sumCat)}.` : 'Optional: one limit for all spending.'}>
        <div className="group">
          {overall ? (
            <BudgetRow line={overall} onClick={() => edit(null, 'Overall')} />
          ) : (
            <button className="cell" onClick={() => edit(null, 'Overall')}>
              <span className="main">Monthly budget</span>
              <span className="value">Not set</span>
              <Chevron />
            </button>
          )}
        </div>
      </Section>
      {lines.categories.length > 0 && (
        <Section header="Category budgets">
          <div className="group">
            {lines.categories.map((l) => {
              const c = s.categoryById.get(l.budget.categoryId!);
              return <BudgetRow key={l.budget.id} line={l} category={c} onClick={() => edit(l.budget.categoryId, c?.name ?? 'Category')} />;
            })}
          </div>
        </Section>
      )}
      <Section header="Add a budget" footer={totalSpent > 0 ? 'Amounts on the right are this month’s spending so far.' : undefined}>
        <div className="group">
          {s.expenseCategories
            .filter((c) => !budgeted.has(c.id))
            .map((c) => (
              <button key={c.id} className="cell with-icon" onClick={() => edit(c.id, c.name)}>
                <CategoryIcon category={c} />
                <span className="main ellipsis">{c.name}</span>
                <span className="value num">{spentBy.get(c.id) ? formatKRW(spentBy.get(c.id)!) : ''}</span>
                <Chevron />
              </button>
            ))}
        </div>
      </Section>
    </Page>
  );
}

