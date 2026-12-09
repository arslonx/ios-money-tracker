import { useMemo, useState } from 'react';
import { deleteTransaction, ensureDebt, restoreDeleted, saveTransaction, type TxInput } from '../db/repo';
import { formatShortDate, todayISO } from '../domain/dates';
import { debtLine, knownPeople } from '../domain/debts';
import { outflowLimit } from '../domain/ledger';
import { appendKey, backspace, formatKRW } from '../domain/money';
import type { DebtAction, DebtDirection, ID, Transaction, TxType } from '../domain/types';
import { useStore } from '../state/store';
import { useUI, type EntryPreset } from '../state/ui';
import { CategoryIcon } from '../ui/bits';
import { useChooseSavingsAccount } from '../ui/widgets';
import { haptic } from '../ui/haptics';
import { IconArrowRight, IconCalendar, IconCard, IconNote, IconTarget, IconTrash } from '../ui/icons';
import { FakeField, NumPad, TextKeyboard } from '../ui/Keyboards';
import { Segmented } from '../ui/Segmented';
import { useBuffer, useBufferValue, type ValueBuffer } from '../ui/textBuffer';
import { Sheet } from '../ui/Sheet';

type Mode = 'expense' | 'income' | 'transfer' | 'debt';

const MODES: Array<{ value: Mode; label: string }> = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'debt', label: 'Lend/Borrow' },
];

const SAVINGS_CHIP = '__savings__';

function compact<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;
}

export function EntrySheet({ open, preset, onClose }: { open: boolean; preset: EntryPreset; onClose: () => void }) {
  const s = useStore();
  const ui = useUI();
  const editing: Transaction | undefined = preset.editId ? s.transactions.find((t) => t.id === preset.editId) : undefined;
  const savingsAccount = s.accounts.find((a) => a.kind === 'savings');
  const chooseSavings = useChooseSavingsAccount();
  const spendingAccount = s.accounts.find((a) => a.kind !== 'savings') ?? s.accounts[0];

  // Initial state comes from the transaction being edited, else the preset.
  const init = useMemo(() => {
    const t = editing;
    const savingsDest = t?.type === 'transfer' && t.toAccountId && s.savingsIds.has(t.toAccountId) && !s.savingsIds.has(t.accountId);
    return {
      mode: (t?.type ?? (preset.savings ? 'expense' : preset.type) ?? 'expense') as Mode,
      amount: t?.amount ?? preset.amount ?? 0,
      categoryId: t?.categoryId ?? preset.categoryId ?? (preset.savings ? SAVINGS_CHIP : undefined),
      accountId: t?.accountId ?? preset.accountId ?? spendingAccount?.id ?? '',
      toAccountId: t?.toAccountId ?? preset.toAccountId ?? (savingsAccount && savingsAccount.id !== (preset.accountId ?? spendingAccount?.id) ? savingsAccount.id : s.accounts.find((a) => a.id !== spendingAccount?.id)?.id),
      goalId: t?.goalId ?? preset.goalId,
      date: t?.date ?? preset.date ?? todayISO(),
      note: t?.note ?? '',
      debtId: t?.debtId ?? preset.debtId,
      debtAction: t?.debtAction ?? preset.debtAction,
      direction: preset.direction ?? ('lent' as DebtDirection),
      person: preset.person ?? '',
      savingsDest: Boolean(savingsDest),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [mode, setMode] = useState<Mode>(init.mode);
  const amountBuf = useBuffer(init.amount);
  const hasAmount = useBufferValue(amountBuf, (v) => v > 0);
  const [categoryId, setCategoryId] = useState<string | undefined>(init.categoryId);
  const [accountId, setAccountId] = useState<ID>(init.accountId);
  const [toAccountId, setToAccountId] = useState<ID | undefined>(init.toAccountId);
  const [goalId, setGoalId] = useState<ID | undefined>(init.goalId);
  const [date, setDate] = useState(init.date);
  const noteBuf = useBuffer(init.note);
  const [noteOpen, setNoteOpen] = useState(Boolean(init.note));
  const [direction, setDirection] = useState<DebtDirection>(init.direction);
  const personBuf = useBuffer(init.person);
  const [newPerson, setNewPerson] = useState(false);
  // Which in-app keyboard is showing: the number pad, or letters for the note / a new person's name.
  const [kb, setKb] = useState<'num' | 'note' | 'person'>('num');
  const [saving, setSaving] = useState(false);

  const fixedDebt = init.debtId ? s.debtById.get(init.debtId) : undefined;
  const fixedAction: DebtAction | undefined = init.debtAction;
  const people = useMemo(() => knownPeople(s.debts), [s.debts]);
  // Typed text lives in buffers; the sheet only re-renders when these derived values change.
  const hasPerson = useBufferValue(personBuf, (v) => v.trim().length > 0);
  const pickedPerson = useBufferValue(personBuf, (v) => (people.includes(v) ? v : ''));
  const goals = s.goals.filter((g) => !g.archivedAt || g.id === goalId);

  const isSavingsChip = mode === 'expense' && categoryId === SAVINGS_CHIP;
  const effectiveTo = isSavingsChip ? savingsAccount?.id : mode === 'transfer' ? toAccountId : undefined;
  const touchesSavings = Boolean(effectiveTo && (s.savingsIds.has(effectiveTo) || s.savingsIds.has(accountId)));
  const showGoal = touchesSavings && s.savingsIds.has(effectiveTo!) !== s.savingsIds.has(accountId) && goals.length > 0;

  // Transfers and savings withdrawals can't take more than the source holds.
  const debtAction: DebtAction = fixedAction ?? (direction === 'lent' ? 'lend' : 'borrow');
  const outType: TxType = isSavingsChip ? 'transfer' : mode;
  const outTo = isSavingsChip ? savingsAccount?.id : toAccountId;
  const outGoal = showGoal ? goalId : undefined;
  const limit = useMemo(
    () => outflowLimit({ type: outType, accountId, toAccountId: outTo, goalId: outGoal, debtAction }, s.accounts, s.transactions, s.savingsIds, editing?.id),
    [outType, accountId, outTo, outGoal, debtAction, s.accounts, s.transactions, s.savingsIds, editing?.id],
  );
  const overLimit = useBufferValue(amountBuf, (v) => Boolean(limit && v > limit.limit));

  const canSave =
    hasAmount &&
    !overLimit &&
    Boolean(accountId) &&
    (mode === 'expense'
      ? Boolean(categoryId) && (!isSavingsChip || !savingsAccount || savingsAccount.id !== accountId)
      : mode === 'income'
        ? Boolean(categoryId)
        : mode === 'transfer'
          ? Boolean(toAccountId && toAccountId !== accountId)
          : Boolean(fixedDebt || hasPerson));

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    setMode(m);
    if (kb === 'person') setKb('num');
    if (m === 'expense' || m === 'income') setCategoryId(undefined);
  };

  async function save() {
    if (!canSave || saving) return;
    let savingsTo = savingsAccount;
    if (isSavingsChip && !savingsTo) {
      savingsTo = await chooseSavings(accountId);
      if (!savingsTo) return;
    }
    setSaving(true);
    try {
      const base = { amount: amountBuf.get(), date, note: noteBuf.get().trim(), accountId };
      let input: TxInput;
      if (isSavingsChip) {
        input = { ...base, type: 'transfer', toAccountId: savingsTo!.id, goalId: showGoal ? goalId : undefined };
      } else if (mode === 'expense' || mode === 'income') {
        input = { ...base, type: mode, categoryId };
      } else if (mode === 'transfer') {
        input = { ...base, type: 'transfer', toAccountId, goalId: showGoal ? goalId : undefined };
      } else {
        const debtId = fixedDebt?.id ?? (await ensureDebt(personBuf.get(), direction));
        input = { ...base, type: 'debt', debtId, debtAction };
      }
      await saveTransaction(compact(input), editing?.id);
      haptic();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!editing) return;
    const ok = await ui.confirm({ title: 'Delete this entry?', confirm: 'Delete', destructive: true });
    if (!ok) return;
    const deleted = await deleteTransaction(editing.id);
    onClose();
    if (deleted) ui.toast('Entry deleted', { label: 'Undo', run: () => void restoreDeleted(deleted) });
  }

  const account = s.accountById.get(accountId);
  const dateLabel = date === todayISO() ? 'Today' : formatShortDate(date, date.slice(0, 4) !== todayISO().slice(0, 4));
  const amountColor = hasAmount && mode === 'income' ? 'var(--green)' : undefined;

  let sub = '';
  if (fixedDebt) {
    const line = debtLine(fixedDebt, s.transactions);
    const verb = fixedAction === 'collect' ? 'Repayment from' : fixedAction === 'repay' ? 'Repayment to' : fixedAction === 'lend' ? 'Lent to' : 'Borrowed from';
    sub = `${verb} ${fixedDebt.person} · ${formatKRW(line.outstanding)} outstanding`;
  } else if (isSavingsChip && savingsAccount) sub = `${account?.name ?? ''} → ${savingsAccount.name}`;
  let subError = false;
  if (limit && overLimit) {
    subError = true;
    const where = limit.source === 'goal' ? `saved for ${s.goalById.get(goalId!)?.name ?? 'this goal'}` : `in ${account?.name ?? 'this account'}`;
    sub = limit.limit > 0 ? `Only ${formatKRW(limit.limit)} ${where}` : `Nothing ${where}`;
  } else if (limit && !sub && (mode === 'transfer' || s.savingsIds.has(accountId))) {
    sub = `${formatKRW(limit.limit)} available`;
  }
  const chipCount = mode === 'expense' ? s.expenseCategories.length + 1 : s.incomeCategories.length;

  const accountSelect = (value: ID, onChange: (id: ID) => void, exclude?: ID) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Account">
      {s.accounts
        .filter((a) => a.id !== exclude)
        .map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
    </select>
  );

  const editingDebt = Boolean(editing && editing.type === 'debt');

  return (
    <Sheet open={open} onClose={onClose} className="entry" bare>
      <div className="entry-top">
        {editingDebt || fixedDebt ? (
          <div className="title3" style={{ textAlign: 'center', fontSize: 17 }}>
            {editing ? 'Edit entry' : fixedAction === 'collect' || fixedAction === 'repay' ? 'Record repayment' : 'Lend / borrow'}
          </div>
        ) : (
          <Segmented value={mode} options={MODES} onChange={switchMode} />
        )}
      </div>

      <AmountDisplay buffer={amountBuf} color={subError ? 'var(--red)' : amountColor} caret={kb === 'num'} onClick={() => setKb('num')} />
      <div className="entry-sub" style={subError ? { color: 'var(--red)', fontWeight: 600 } : undefined}>{sub}</div>

      <div className="selector">
        {(mode === 'expense' || mode === 'income') && (
          <div className="cat-grid" style={{ gridTemplateColumns: chipCount <= 8 ? 'repeat(4, minmax(0, 1fr))' : `repeat(${Math.ceil(chipCount / 2)}, var(--chip-w))` }}>
            {(mode === 'expense' ? s.expenseCategories : s.incomeCategories).map((c) => (
              <button
                key={c.id}
                className={`cat-chip${categoryId === c.id ? ' on' : ''}`}
                style={{ ['--chip-color' as string]: c.color }}
                onClick={() => setCategoryId(c.id)}
              >
                <CategoryIcon category={c} />
                <span className="ellipsis">{c.name}</span>
              </button>
            ))}
            {mode === 'expense' && (
              <button className={`cat-chip${isSavingsChip ? ' on' : ''}`} style={{ ['--chip-color' as string]: 'var(--green)' }} onClick={() => {
                  setCategoryId(SAVINGS_CHIP);
                  if (!savingsAccount) void chooseSavings(accountId);
                }}
              >
                <CategoryIcon category={{ icon: '💰', color: '#34C759' }} />
                <span className="ellipsis">Savings</span>
              </button>
            )}
          </div>
        )}

        {mode === 'transfer' && (
          <>
            <div className="row-label">From</div>
            <div className="chip-row" style={{ margin: 0 }}>
              {s.accounts.map((a) => (
                <button
                  key={a.id}
                  className={`pill${a.id === accountId ? ' on' : ''}`}
                  onClick={() => {
                    setAccountId(a.id);
                    if (a.id === toAccountId) setToAccountId(s.accounts.find((x) => x.id !== a.id)?.id);
                  }}
                >
                  {a.name}
                </button>
              ))}
            </div>
            <div className="row-label" style={{ marginTop: 6 }}>To</div>
            <div className="chip-row" style={{ margin: 0 }}>
              {s.accounts.map((a) => (
                <button key={a.id} className={`pill${a.id === toAccountId ? ' on' : ''}`} disabled={a.id === accountId} style={a.id === accountId ? { opacity: 0.35 } : undefined} onClick={() => setToAccountId(a.id)}>
                  {a.name}
                </button>
              ))}
            </div>
          </>
        )}

        {mode === 'debt' && fixedDebt && (
          <div className="debt-info">
            <div className="headline">{fixedDebt.person}</div>
            <div className="footnote muted">
              {fixedDebt.direction === 'lent' ? 'Owes you' : 'You owe'} {formatKRW(debtLine(fixedDebt, s.transactions).outstanding)}
            </div>
          </div>
        )}

        {mode === 'debt' && !fixedDebt && (
          <>
            <div style={{ padding: '0 16px 8px' }}>
              <Segmented
                value={direction}
                options={[
                  { value: 'lent', label: 'I lent money' },
                  { value: 'borrowed', label: 'I borrowed money' },
                ]}
                onChange={setDirection}
              />
            </div>
            <div className="row-label">{direction === 'lent' ? 'To whom?' : 'From whom?'}</div>
            {newPerson || people.length === 0 ? (
              <div style={{ margin: '0 0 0' }}>
                <FakeField buffer={personBuf} placeholder="Name" active={kb === 'person'} onActivate={() => setKb('person')} />
              </div>
            ) : (
              <div className="chip-row" style={{ margin: 0 }}>
                {people.map((p) => (
                  <button key={p} className={`pill${p === pickedPerson ? ' on' : ''}`} onClick={() => personBuf.set(p)}>
                    {p}
                  </button>
                ))}
                <button
                  className="pill"
                  onClick={() => {
                    personBuf.set('');
                    setNewPerson(true);
                    setKb('person');
                  }}
                >
                  + New person
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="meta-row">
        <label className={`pill${date !== todayISO() ? ' set' : ''}`}>
          <IconCalendar />
          {dateLabel}
          <input type="date" value={date} max="2100-12-31" onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        {mode !== 'transfer' && (
          <label className="pill">
            <IconCard />
            {account?.name ?? 'Account'}
            {accountSelect(accountId, setAccountId)}
          </label>
        )}
        {showGoal && (
          <label className={`pill${goalId ? ' set' : ''}`}>
            <IconTarget />
            {goalId ? s.goalById.get(goalId)?.name : 'Goal'}
            <select value={goalId ?? ''} onChange={(e) => setGoalId(e.target.value || undefined)} aria-label="Goal">
              <option value="">No goal</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {!noteOpen && (
          <button
            className="pill"
            onClick={() => {
              setNoteOpen(true);
              setKb('note');
            }}
          >
            <IconNote />
            Note
          </button>
        )}
      </div>
      {noteOpen && (
        <FakeField buffer={noteBuf} placeholder="Add a note" active={kb === 'note'} onActivate={() => setKb('note')} icon={<IconNote style={{ width: 16, height: 16, color: 'var(--label-2)', flexShrink: 0 }} />} />
      )}

      <div className="keypad-area">
        {kb === 'num' ? (
          <NumPad onKey={(k) => amountBuf.set((v) => (k === 'back' ? backspace(v) : appendKey(v, k)))} />
        ) : (
          <TextKeyboard
            key={kb}
            buffer={kb === 'note' ? noteBuf : personBuf}
            maxLength={kb === 'note' ? 200 : 40}
            onDone={() => setKb('num')}
          />
        )}
        <div className="save-row">
          {editing && (
            <button className="btn danger" onClick={remove} aria-label="Delete">
              <IconTrash />
            </button>
          )}
          <button className="btn" disabled={!canSave || saving} onClick={save}>
            {editing ? 'Save changes' : 'Save'}
            {mode === 'transfer' && !editing && <IconArrowRight style={{ width: 18, height: 18 }} />}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** Only this re-renders while typing an amount. */
function AmountDisplay({ buffer, color, caret, onClick }: { buffer: ValueBuffer<number>; color?: string; caret: boolean; onClick: () => void }) {
  const amount = useBufferValue(buffer);
  return (
    <button type="button" className={`amount-display num${amount === 0 ? ' placeholder' : ''}${amount >= 1e9 ? ' long' : ''}`} style={{ color }} onClick={onClick} aria-live="polite">
      {formatKRW(amount)}
      {caret && <span className="caret" />}
    </button>
  );
}
