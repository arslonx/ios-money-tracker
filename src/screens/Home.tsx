import { useMemo } from 'react';
import { needsBackupReminder } from '../domain/backup';
import { budgetLines } from '../domain/budgets';
import { diffDays } from '../domain/dates';
import { debtSummary } from '../domain/debts';
import { periodTotals, sortTxDesc } from '../domain/ledger';
import { formatKRW } from '../domain/money';
import { periodLabel } from '../domain/period';
import { buildSuggestions } from '../domain/suggestions';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { CategoryIcon, Chevron, Progress, Section } from '../ui/bits';
import { useNav } from '../ui/nav';
import { Page } from '../ui/Page';
import { TxRow } from '../ui/TxRow';
import { BudgetRow, SuggestionCard, useDismissed } from '../ui/widgets';

export const ACCOUNT_ICON: Record<string, string> = { card: '💳', savings: '🏦', cash: '💵', other: '👛' };

export function Home() {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const [dismissed, dismiss] = useDismissed();

  const totals = useMemo(() => periodTotals(s.transactions, s.period, s.savingsIds), [s.transactions, s.period, s.savingsIds]);
  const budgets = useMemo(() => budgetLines(s.budgets, s.transactions, s.period), [s.budgets, s.transactions, s.period]);
  const debts = useMemo(() => debtSummary(s.debts, s.transactions), [s.debts, s.transactions]);
  const suggestions = useMemo(
    () => buildSuggestions({ txs: s.transactions, categories: s.categories, goals: s.goals, savingsIds: s.savingsIds, today: s.today, payday: s.payday, dismissed }),
    // dismissed is rebuilt each render; its contents come from s.meta
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.transactions, s.categories, s.goals, s.savingsIds, s.today, s.payday, s.meta],
  );
  const recent = useMemo(() => [...s.transactions].sort(sortTxDesc).slice(0, 5), [s.transactions]);

  const daysLeft = diffDays(s.today, s.period.end) + 1;
  const totalBalance = [...s.balances.values()].reduce((a, b) => a + b, 0);
  const firstData = s.transactions.reduce<number | undefined>((m, t) => (m === undefined || t.createdAt < m ? t.createdAt : m), undefined);
  const showBackup = needsBackupReminder(s.meta.get('lastBackupAt') as number | undefined, firstData) && !dismissed.has(`backup:${s.period.start}`);
  const empty = s.transactions.length === 0;

  return (
    <Page
      title="Home"
      large
      subtitle={
        <span className="subhead muted">
          {periodLabel(s.period)} · {daysLeft === 1 ? 'last day' : `${daysLeft} days left`}
        </span>
      }
    >
      {showBackup && (
        <div className="banner neutral">
          <div className="e">💾</div>
          <div style={{ flex: 1 }}>
            <div className="t">Time for a backup</div>
            <div className="d">iOS can clear web app data. Save a copy of your data to Files — it takes a few seconds.</div>
            <div className="acts">
              <button className="btn small" onClick={() => nav.push({ name: 'backup' })}>
                Back up now
              </button>
              <button className="btn small secondary" onClick={() => dismiss(`backup:${s.period.start}`)}>
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-title">Left this month</div>
        <div className={`hero-amount num${totals.left < 0 ? ' neg' : ''}`}>{formatKRW(totals.left)}</div>
        <div className="stat-row">
          <div className="stat">
            <div className="label">Income</div>
            <div className="value num pos">{formatKRW(totals.income)}</div>
          </div>
          <div className="stat">
            <div className="label">Spent</div>
            <div className="value num">{formatKRW(totals.expense)}</div>
          </div>
          <div className="stat">
            <div className="label">Saved</div>
            <div className="value num">{formatKRW(totals.saved)}</div>
          </div>
        </div>
        {totals.debt !== 0 && (
          <button className="footnote muted num" style={{ display: 'block', marginTop: 10, textAlign: 'left' }} onClick={() => nav.push({ name: 'debts' })}>
            {totals.debt < 0 ? `Includes ${formatKRW(-totals.debt)} lent out this month` : `Includes ${formatKRW(totals.debt)} borrowed or paid back to you`}
          </button>
        )}
        {budgets.overall && (
          <button style={{ display: 'block', width: '100%', marginTop: 14, textAlign: 'left' }} onClick={() => nav.push({ name: 'budgets' })}>
            <Progress ratio={budgets.overall.ratio} state={budgets.overall.state} />
            <div className="footnote muted num" style={{ marginTop: 6 }}>
              {budgets.overall.remaining >= 0
                ? `${formatKRW(budgets.overall.remaining)} of ${formatKRW(budgets.overall.limit)} budget left`
                : `${formatKRW(-budgets.overall.remaining)} over your ${formatKRW(budgets.overall.limit)} budget`}
            </div>
          </button>
        )}
        <div className="card-line">
          <span className="subhead muted">Total balance</span>
          <span className={`subhead num${totalBalance < 0 ? ' neg' : ''}`} style={{ fontWeight: 600 }}>{formatKRW(totalBalance)}</span>
        </div>
      </div>

      {empty && (
        <div className="banner neutral">
          <div className="e">👋</div>
          <div style={{ flex: 1 }}>
            <div className="t">Welcome to Won</div>
            <div className="d">Start by adding this month’s salary, then log expenses with the + button. Everything stays on your iPhone.</div>
            <div className="acts">
              <button className="btn small" onClick={() => ui.openEntry({ type: 'income' })}>
                Add income
              </button>
            </div>
          </div>
        </div>
      )}

      {suggestions[0] && (
        <div style={{ marginBottom: 16 }}>
          <SuggestionCard suggestion={suggestions[0]} onDismiss={() => dismiss(suggestions[0]!.id)} />
          {suggestions.length > 1 && (
            <button className="footnote tint" style={{ padding: '0 4px' }} onClick={() => nav.switchTab('savings')}>
              {suggestions.length - 1} more suggestion{suggestions.length > 2 ? 's' : ''} in Savings
            </button>
          )}
        </div>
      )}

      <Section header="Accounts" action={<span className="num" style={{ textTransform: 'none' }}>{formatKRW(totalBalance)}</span>}>
        <div className="group">
          {s.accounts.map((a) => (
            <button key={a.id} className="cell with-icon" onClick={() => nav.push({ name: 'txList', title: a.name, filter: { accountIds: [a.id] } })}>
              <CategoryIcon category={{ icon: ACCOUNT_ICON[a.kind] ?? '👛', color: a.kind === 'savings' ? '#34C759' : '#007AFF' }} />
              <span className="main title ellipsis">{a.name}</span>
              <span className={`num${(s.balances.get(a.id) ?? 0) < 0 ? ' neg' : ''}`}>{formatKRW(s.balances.get(a.id) ?? 0)}</span>
              <Chevron />
            </button>
          ))}
        </div>
      </Section>

      {(debts.owedToMe > 0 || debts.iOwe > 0) && (
        <Section header="Lent & borrowed">
          <div className="group">
            <button className="cell with-icon" onClick={() => nav.push({ name: 'debts' })}>
              <CategoryIcon category={{ icon: '🤝', color: '#5856D6' }} />
              <span className="main">
                {debts.owedToMe > 0 && (
                  <span className="title">
                    Owed to you <span className="num pos">{formatKRW(debts.owedToMe)}</span>
                  </span>
                )}
                {debts.iOwe > 0 && (
                  <span className={debts.owedToMe > 0 ? 'sub' : 'title'}>
                    You owe <span className="num">{formatKRW(debts.iOwe)}</span>
                  </span>
                )}
              </span>
              <Chevron />
            </button>
          </div>
        </Section>
      )}

      <Section header="Budgets" action={<button className="link" onClick={() => nav.push({ name: 'budgets' })}>{budgets.categories.length ? 'See all' : 'Set up'}</button>}>
        {budgets.categories.length > 0 ? (
          <div className="group">
            {budgets.categories.slice(0, 3).map((l) => (
              <BudgetRow key={l.budget.id} line={l} category={s.categoryById.get(l.budget.categoryId!)} onClick={() => nav.push({ name: 'budgets' })} />
            ))}
          </div>
        ) : (
          <div className="group">
            <button className="cell action" onClick={() => nav.push({ name: 'budgets' })}>
              Set monthly limits for categories
            </button>
          </div>
        )}
      </Section>

      {!empty && (
        <Section header="Recent" action={<button className="link" onClick={() => nav.switchTab('transactions')}>See all</button>}>
          <div className="group">
            {recent.map((t) => (
              <TxRow key={t.id} tx={t} />
            ))}
          </div>
        </Section>
      )}
    </Page>
  );
}
