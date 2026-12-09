import { useMemo } from 'react';
import { deleteDebt, updateDebt } from '../db/repo';
import { formatShortDate, parseISO } from '../domain/dates';
import { debtLine, debtSummary, debtTransactions, type DebtLine } from '../domain/debts';
import { sortTxDesc } from '../domain/ledger';
import { formatKRW } from '../domain/money';
import type { ID } from '../domain/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { Chevron, Empty, Progress, Section } from '../ui/bits';
import { useNav } from '../ui/nav';
import { Page } from '../ui/Page';
import { TxRow } from '../ui/TxRow';

function initials(name: string) {
  return name.trim().slice(0, 1).toUpperCase() || '?';
}

function Avatar({ name, direction }: { name: string; direction: 'lent' | 'borrowed' }) {
  return (
    <span className="icon-badge round" style={{ background: direction === 'lent' ? 'color-mix(in srgb, var(--green) 20%, transparent)' : 'color-mix(in srgb, var(--orange) 20%, transparent)', fontSize: 15, fontWeight: 700, color: direction === 'lent' ? 'var(--green)' : 'var(--orange)' }}>
      {initials(name)}
    </span>
  );
}

function DebtRow({ l, today }: { l: DebtLine; today: string }) {
  const nav = useNav();
  const due = l.debt.dueDate;
  const overdue = !l.settled && due && due < today;
  return (
    <button className="cell with-icon" onClick={() => nav.push({ name: 'debt', id: l.debt.id })}>
      <Avatar name={l.debt.person} direction={l.debt.direction} />
      <span className="main">
        <span className="title ellipsis">{l.debt.person}</span>
        <span className="sub">
          {l.settled ? 'Settled' : l.paid > 0 ? `${formatKRW(l.paid)} of ${formatKRW(l.principal)} paid back` : `${l.debt.direction === 'lent' ? 'Lent' : 'Borrowed'} ${formatKRW(l.principal)}`}
          {due && !l.settled && <span style={overdue ? { color: 'var(--red)' } : undefined}> · due {formatShortDate(due)}</span>}
        </span>
      </span>
      <span className={`num${l.settled ? ' faint' : ''}`}>{formatKRW(l.settled ? l.principal : l.outstanding)}</span>
      <Chevron />
    </button>
  );
}

export function Debts() {
  const s = useStore();
  const ui = useUI();
  const sum = useMemo(() => debtSummary(s.debts, s.transactions), [s.debts, s.transactions]);
  const owed = sum.lines.filter((l) => !l.settled && l.debt.direction === 'lent');
  const owe = sum.lines.filter((l) => !l.settled && l.debt.direction === 'borrowed');
  const settled = sum.lines.filter((l) => l.settled);

  return (
    <Page title="Lent & borrowed" right={<button className="nav-btn" onClick={() => ui.openEntry({ type: 'debt' })}>Add</button>}>
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="stat-row" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 0 }}>
          <div className="stat">
            <div className="label">Owed to you</div>
            <div className="big-amount num pos">{formatKRW(sum.owedToMe)}</div>
          </div>
          <div className="stat">
            <div className="label">You owe</div>
            <div className={`big-amount num${sum.iOwe > 0 ? '' : ' faint'}`}>{formatKRW(sum.iOwe)}</div>
          </div>
        </div>
        <p className="footnote muted" style={{ marginTop: 10 }}>Lending and borrowing change your account balances, but don’t count as spending or income.</p>
      </div>

      {sum.lines.length === 0 && (
        <Empty emoji="🤝" title="No IOUs" action={<button className="btn small" onClick={() => ui.openEntry({ type: 'debt' })}>Record one</button>}>
          Lent a friend money, or borrowed some? Keep track of who owes what here.
        </Empty>
      )}
      {owed.length > 0 && (
        <Section header="They owe you">
          <div className="group">{owed.map((l) => <DebtRow key={l.debt.id} l={l} today={s.today} />)}</div>
        </Section>
      )}
      {owe.length > 0 && (
        <Section header="You owe">
          <div className="group">{owe.map((l) => <DebtRow key={l.debt.id} l={l} today={s.today} />)}</div>
        </Section>
      )}
      {settled.length > 0 && (
        <Section header="Settled">
          <div className="group">{settled.map((l) => <DebtRow key={l.debt.id} l={l} today={s.today} />)}</div>
        </Section>
      )}
    </Page>
  );
}

export function DebtDetail({ id }: { id: ID }) {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const debt = s.debtById.get(id);
  const line = useMemo(() => (debt ? debtLine(debt, s.transactions) : null), [debt, s.transactions]);
  const history = useMemo(() => debtTransactions(id, s.transactions).sort(sortTxDesc), [id, s.transactions]);
  if (!debt || !line) return <Page title="Person"><Empty emoji="🤷" title="Not found">This record was deleted.</Empty></Page>;
  const lent = debt.direction === 'lent';
  const year = parseISO(s.today).y;

  const remove = async () => {
    const ok = await ui.confirm({ title: `Delete ${debt.person}?`, message: `This deletes ${history.length} ${history.length === 1 ? 'entry' : 'entries'} and reverses their effect on your balances.`, confirm: 'Delete', destructive: true });
    if (!ok) return;
    nav.pop();
    await deleteDebt(id);
  };

  const toggleSettled = async () => {
    if (debt.settledAt) {
      await updateDebt(id, { settledAt: undefined });
      return;
    }
    const ok = await ui.confirm({
      title: 'Mark as settled?',
      message: `${formatKRW(line.outstanding)} is still open. Marking it settled closes it without recording a payment (e.g. forgiven).`,
      confirm: 'Mark settled',
    });
    if (ok) await updateDebt(id, { settledAt: Date.now() });
  };

  return (
    <Page title={debt.person}>
      <div className="card" style={{ textAlign: 'center', marginBottom: 12 }}>
        <div className="subhead muted">{line.settled ? 'Settled' : lent ? `${debt.person} owes you` : `You owe ${debt.person}`}</div>
        <div className={`hero-amount num${line.settled ? ' faint' : lent ? ' pos' : ''}`}>{formatKRW(line.outstanding)}</div>
        <div className="footnote muted num" style={{ margin: '4px 0 12px' }}>
          {formatKRW(line.paid)} of {formatKRW(line.principal)} paid back
        </div>
        <Progress ratio={line.principal ? line.paid / line.principal : 0} thick />
      </div>
      {!line.settled && (
        <div className="btn-row" style={{ marginBottom: 24 }}>
          <button className="btn" onClick={() => ui.openEntry({ type: 'debt', debtId: id, debtAction: lent ? 'collect' : 'repay', amount: line.outstanding })}>
            {lent ? 'Got paid back' : 'Pay back'}
          </button>
          <button className="btn secondary" onClick={() => ui.openEntry({ type: 'debt', debtId: id, debtAction: lent ? 'lend' : 'borrow' })}>
            {lent ? 'Lend more' : 'Borrow more'}
          </button>
        </div>
      )}
      <Section>
        <div className="group">
          <label className="cell">
            <span className="main">Due date</span>
            <input className="cell-input" type="date" value={debt.dueDate ?? ''} onChange={(e) => void updateDebt(id, { dueDate: e.target.value || undefined })} style={{ maxWidth: 160 }} />
          </label>
          <label className="cell">
            <input className="cell-input left" placeholder="Note" defaultValue={debt.note} onBlur={(e) => e.target.value !== debt.note && void updateDebt(id, { note: e.target.value.trim() })} maxLength={200} />
          </label>
        </div>
        {debt.dueDate && <div className="section-footer">Due {formatShortDate(debt.dueDate, parseISO(debt.dueDate).y !== year)}.</div>}
      </Section>
      <Section header="History">
        <div className="group">{history.map((t) => <TxRow key={t.id} tx={t} />)}</div>
      </Section>
      <Section>
        <div className="group">
          {(line.outstanding > 0 || debt.settledAt) && (
            <button className="cell action" onClick={toggleSettled} style={{ justifyContent: 'center' }}>
              {debt.settledAt ? 'Reopen' : 'Mark as settled'}
            </button>
          )}
          <button className="cell destructive" onClick={remove}>Delete {debt.person}</button>
        </div>
      </Section>
    </Page>
  );
}
