import { useMemo, useState } from 'react';
import { deleteGoal, saveGoal } from '../db/repo';
import { formatShortDate, parseISO } from '../domain/dates';
import { COLOR_CHOICES, EMOJI_CHOICES } from '../domain/defaults';
import { periodTotals, sortTxDesc } from '../domain/ledger';
import { formatKRW } from '../domain/money';
import { buildSuggestions, goalPlan, safeToSave, type GoalPlan } from '../domain/suggestions';
import type { Goal, ID } from '../domain/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { Chevron, Empty, Progress, Section } from '../ui/bits';
import { IconPlus } from '../ui/icons';
import { useNav } from '../ui/nav';
import { Page } from '../ui/Page';
import { TxRow } from '../ui/TxRow';
import { SuggestionCard, useChooseSavingsAccount, useDismissed, useMoveToSavings } from '../ui/widgets';

function planTag(plan: GoalPlan, goal: Goal) {
  if (plan.done) return <span className="tag green">Done 🎉</span>;
  if (plan.overdue) return <span className="tag red">Past deadline</span>;
  if (!goal.deadline) return null;
  if (plan.onTrack === true) return <span className="tag green">On track</span>;
  if (plan.onTrack === false) return <span className="tag orange">Behind</span>;
  return <span className="tag gray">Just started</span>;
}

function planText(plan: GoalPlan, goal: Goal, year: number): string {
  if (plan.done) return 'Goal reached. Nice work!';
  if (plan.overdue) return `The deadline passed with ${formatKRW(plan.remaining)} to go. Pick a new date to get a fresh plan.`;
  if (goal.deadline && plan.perPeriod !== undefined) {
    const by = formatShortDate(goal.deadline, parseISO(goal.deadline).y !== year);
    return `Save ${formatKRW(plan.perPeriod)} a month to reach it by ${by}.`;
  }
  if (plan.etaPeriods) return `At your recent pace (${formatKRW(plan.recentPace ?? 0)}/month), about ${plan.etaPeriods} month${plan.etaPeriods === 1 ? '' : 's'} to go.`;
  return `${formatKRW(plan.remaining)} to go.`;
}

export function Savings() {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const move = useMoveToSavings();
  const chooseSavings = useChooseSavingsAccount();
  const [dismissed, dismiss] = useDismissed();
  const year = parseISO(s.today).y;

  const savingsBalance = s.accounts.filter((a) => a.kind === 'savings').reduce((sum, a) => sum + (s.balances.get(a.id) ?? 0), 0);
  const savedThis = useMemo(() => periodTotals(s.transactions, s.period, s.savingsIds).saved, [s.transactions, s.period, s.savingsIds]);
  const safe = useMemo(() => safeToSave(s.transactions, s.period, s.today, s.payday, s.savingsIds), [s.transactions, s.period, s.today, s.payday, s.savingsIds]);
  const goals = s.goals.filter((g) => !g.archivedAt).sort((a, b) => a.createdAt - b.createdAt);
  const plans = useMemo(() => new Map(goals.map((g) => [g.id, goalPlan(g, s.transactions, s.savingsIds, s.today, s.payday)])), [goals, s.transactions, s.savingsIds, s.today, s.payday]);
  const assigned = [...plans.values()].reduce((a, p) => a + p.saved, 0);
  const suggestions = useMemo(
    () => buildSuggestions({ txs: s.transactions, categories: s.categories, goals: s.goals, savingsIds: s.savingsIds, today: s.today, payday: s.payday, dismissed }).filter((x) => !x.id.startsWith('safe:')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.transactions, s.categories, s.goals, s.savingsIds, s.today, s.payday, s.meta],
  );

  return (
    <Page title="Savings" large>
      {!s.accounts.some((a) => a.kind === 'savings') && (
        <div className="banner caution">
          <div className="e">🏦</div>
          <div style={{ flex: 1 }}>
            <div className="t">Choose your savings account</div>
            <div className="d">None of your accounts is set to type Savings yet, so saving money and goals can’t work.</div>
            <div className="acts">
              <button className="btn small" onClick={() => void chooseSavings()}>
                Choose account
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="card-title">Savings balance</div>
        <div className="hero-amount num">{formatKRW(savingsBalance)}</div>
        <div className="footnote muted num" style={{ marginTop: 2 }}>
          {savedThis >= 0 ? `${formatKRW(savedThis)} saved this month` : `${formatKRW(-savedThis)} withdrawn this month`}
        </div>
        <div style={{ marginTop: 14 }}>
          <button className="btn secondary" onClick={() => ui.openEntry({ savings: true })}>
            <IconPlus style={{ width: 18, height: 18 }} /> Add to savings
          </button>
        </div>
      </div>

      {safe.income > 0 && (
        <div className="card" style={{ marginBottom: 28 }}>
          <div className="card-title">Safe to save this month</div>
          <div className={`big-amount num${safe.amount > 0 ? ' pos' : ''}`}>{formatKRW(safe.amount)}</div>
          <div className="group" style={{ margin: '12px -16px 0', background: 'transparent' }}>
            {[
              ['Income', safe.income],
              ['Spent so far', -safe.spent],
              ['Already saved', -safe.saved],
              ...(safe.lent < 0 ? [['Lent out', safe.lent]] : []),
              [`Expected until ${formatShortDate(s.period.end)}`, -safe.expectedRemaining],
              ['Small buffer (5%)', -safe.buffer],
            ].map(([k, v]) => (
              <div key={k as string} className="cell" style={{ minHeight: 36, background: 'transparent' }}>
                <span className="main subhead muted">{k}</span>
                <span className="subhead num">{formatKRW(v as number, { sign: (v as number) > 0 })}</span>
              </div>
            ))}
          </div>
          <p className="footnote muted" style={{ margin: '8px 0 12px' }}>
            {safe.basis === 'history'
              ? 'Expected spending is based on your last few months.'
              : safe.basis === 'pace'
                ? 'Expected spending is based on this month so far. It gets smarter after your first full month.'
                : 'No spending logged yet this month.'}
          </p>
          <button className="btn" disabled={safe.amount <= 0} onClick={() => void move(safe.amount)}>
            {safe.amount > 0 ? `Move ${formatKRW(safe.amount)} to savings` : 'Nothing spare yet'}
          </button>
        </div>
      )}

      <Section header="Goals" big action={<button className="link" onClick={() => nav.push({ name: 'goalEdit' })}>New goal</button>} footer={goals.length > 0 && savingsBalance - assigned > 0 ? `${formatKRW(savingsBalance - assigned)} of your savings isn’t assigned to a goal.` : undefined}>
        {goals.length === 0 ? (
          <div className="card">
            <Empty emoji="🎯" title="Save for something" action={<button className="btn small" onClick={() => nav.push({ name: 'goalEdit' })}>Create a goal</button>}>
              A trip, a new laptop, an emergency fund — set a target and we’ll tell you how much to save each month.
            </Empty>
          </div>
        ) : (
          goals.map((g) => {
            const plan = plans.get(g.id)!;
            return (
              <button key={g.id} className="card pressable" style={{ display: 'block', width: '100%', textAlign: 'left' }} onClick={() => nav.push({ name: 'goal', id: g.id })}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="icon-badge lg" style={{ background: `color-mix(in srgb, ${g.color} 22%, transparent)` }}>{g.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="headline ellipsis">{g.name}</span>
                      {planTag(plan, g)}
                    </div>
                    <div className="footnote muted num">
                      {formatKRW(plan.saved)} of {formatKRW(g.target)}
                      {g.deadline && ` · by ${formatShortDate(g.deadline, parseISO(g.deadline).y !== year)}`}
                    </div>
                  </div>
                  <Chevron />
                </div>
                <div style={{ marginTop: 12 }}>
                  <Progress ratio={plan.progress} thick color={g.color} />
                </div>
                <div className="footnote muted" style={{ marginTop: 8 }}>{planText(plan, g, year)}</div>
              </button>
            );
          })
        )}
      </Section>

      {suggestions.length > 0 && (
        <Section header="Suggestions" big>
          {suggestions.map((sg) => (
            <SuggestionCard key={sg.id} suggestion={sg} onDismiss={() => dismiss(sg.id)} />
          ))}
        </Section>
      )}
    </Page>
  );
}

export function GoalDetail({ id }: { id: ID }) {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const goal = s.goalById.get(id);
  const year = parseISO(s.today).y;
  const plan = useMemo(() => (goal ? goalPlan(goal, s.transactions, s.savingsIds, s.today, s.payday) : null), [goal, s.transactions, s.savingsIds, s.today, s.payday]);
  const history = useMemo(() => s.transactions.filter((t) => t.goalId === id).sort(sortTxDesc), [s.transactions, id]);
  if (!goal || !plan) return <Page title="Goal"><Empty emoji="🤷" title="Goal not found" /></Page>;
  const savings = s.accounts.find((a) => a.kind === 'savings');
  const spending = s.accounts.find((a) => a.kind !== 'savings');

  return (
    <Page title={goal.name} right={<button className="nav-btn" onClick={() => nav.push({ name: 'goalEdit', id })}>Edit</button>}>
      <div className="card" style={{ textAlign: 'center', marginBottom: 12 }}>
        <div style={{ fontSize: 44 }}>{goal.icon}</div>
        <div className="title2" style={{ marginTop: 4 }}>{goal.name}</div>
        <div className="hero-amount num" style={{ marginTop: 8 }}>{formatKRW(plan.saved)}</div>
        <div className="subhead muted num">of {formatKRW(goal.target)} · {Math.floor(plan.progress * 100)}%</div>
        <div style={{ margin: '14px 0 8px' }}>
          <Progress ratio={plan.progress} thick color={goal.color} />
        </div>
        <div style={{ marginTop: 10 }}>{planTag(plan, goal)}</div>
        <p className="subhead" style={{ marginTop: 10 }}>{planText(plan, goal, year)}</p>
        {plan.recentPace !== null && !plan.done && <p className="footnote muted" style={{ marginTop: 4 }}>Recently: about {formatKRW(plan.recentPace)} a month.</p>}
      </div>
      <div className="btn-row" style={{ marginBottom: 28 }}>
        <button className="btn" onClick={() => ui.openEntry({ savings: true, goalId: id, amount: plan.perPeriod && !plan.done ? plan.perPeriod : undefined })}>
          Add money
        </button>
        <button className="btn secondary" disabled={!savings || !spending || plan.saved <= 0} onClick={() => ui.openEntry({ type: 'transfer', accountId: savings!.id, toAccountId: spending!.id, goalId: id })}>
          Withdraw
        </button>
      </div>
      <Section header="History">
        {history.length ? (
          <div className="group">
            {history.map((t) => (
              <TxRow key={t.id} tx={t} />
            ))}
          </div>
        ) : (
          <p className="footnote muted" style={{ padding: '0 16px' }}>No money assigned yet. Tap “Add money”, or pick this goal when you move money to savings.</p>
        )}
      </Section>
    </Page>
  );
}

export function GoalEdit({ id }: { id?: ID }) {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const existing = id ? s.goalById.get(id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [target, setTarget] = useState(existing?.target ?? 0);
  const [deadline, setDeadline] = useState(existing?.deadline ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? '🎯');
  const [color, setColor] = useState(existing?.color ?? COLOR_CHOICES[7]!);
  const valid = name.trim().length > 0 && target > 0;

  const save = async () => {
    if (!valid) return;
    await saveGoal({ id, name: name.trim(), target, icon, color, ...(deadline ? { deadline } : {}), ...(existing?.archivedAt ? { archivedAt: existing.archivedAt } : {}) });
    nav.pop();
  };
  const remove = async () => {
    const ok = await ui.confirm({ title: `Delete “${existing!.name}”?`, message: 'Money stays in your savings account; it just won’t be assigned to this goal.', confirm: 'Delete goal', destructive: true });
    if (!ok) return;
    nav.pop();
    nav.pop();
    await deleteGoal(id!);
  };

  return (
    <Page title={existing ? 'Edit goal' : 'New goal'} noTabbar right={<button className="nav-btn bold" disabled={!valid} onClick={save}>{existing ? 'Save' : 'Add'}</button>}>
      <Section>
        <div className="group">
          <label className="cell">
            <span style={{ fontSize: 24 }}>{icon}</span>
            <input className="cell-input left" placeholder="Goal name (e.g. Jeju trip)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus={!existing} />
          </label>
          <button
            className="cell"
            onClick={async () => {
              const v = await ui.promptAmount({ title: 'Target amount', initial: target });
              if (v) setTarget(v);
            }}
          >
            <span className="main">Target</span>
            <span className={`value num${target ? '' : ' faint'}`} style={target ? { color: 'var(--label)' } : undefined}>{target ? formatKRW(target) : 'Set amount'}</span>
            <Chevron />
          </button>
          <label className="cell">
            <span className="main">Deadline</span>
            <input className="cell-input" type="date" value={deadline} min={s.today} onChange={(e) => setDeadline(e.target.value)} style={{ maxWidth: 160 }} />
            {deadline && (
              <button className="tint subhead" onClick={(e) => { e.preventDefault(); setDeadline(''); }}>
                Clear
              </button>
            )}
          </label>
        </div>
        <div className="section-footer">The deadline is optional. With one, you’ll see how much to save each month.</div>
      </Section>
      <Section header="Icon">
        <div className="group emoji-grid">
          {EMOJI_CHOICES.map((e) => (
            <button key={e} className={e === icon ? 'on' : ''} onClick={() => setIcon(e)}>
              {e}
            </button>
          ))}
        </div>
      </Section>
      <Section header="Color">
        <div className="group swatches">
          {COLOR_CHOICES.map((c) => (
            <button key={c} className={`swatch${c === color ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
          ))}
        </div>
      </Section>
      {existing && (
        <Section>
          <div className="group">
            <button className="cell destructive" onClick={remove}>Delete goal</button>
          </div>
        </Section>
      )}
    </Page>
  );
}
