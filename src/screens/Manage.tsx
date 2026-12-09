import { Reorder, useDragControls } from 'framer-motion';
import { useEffect, useState } from 'react';
import { accountUsage, categoryUsage, deleteAccount, deleteCategory, reorder, saveAccount, saveCategory } from '../db/repo';
import { COLOR_CHOICES, EMOJI_CHOICES } from '../domain/defaults';
import { formatShortDate, todayISO } from '../domain/dates';
import { spendableBalance } from '../domain/ledger';
import { formatKRW } from '../domain/money';
import type { AccountKind, Category, CategoryKind, ID } from '../domain/types';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { CategoryIcon, Chevron, Section } from '../ui/bits';
import { IconGrip } from '../ui/icons';
import { useNav } from '../ui/nav';
import { Page } from '../ui/Page';
import { Segmented } from '../ui/Segmented';
import { ACCOUNT_ICON } from './Home';

// ---------- Accounts ----------

export function Accounts() {
  const s = useStore();
  const nav = useNav();
  const total = spendableBalance(s.accounts, s.balances);
  const hasSavings = s.accounts.some((a) => a.kind === 'savings');
  return (
    <Page title="Accounts" right={<button className="nav-btn" onClick={() => nav.push({ name: 'account' })}>Add</button>}>
      <Section footer="Expenses and income change the balance of the account you pick. Transfers move money between accounts and don’t count as spending.">
        <div className="group">
          {s.accounts.map((a) => (
            <button key={a.id} className="cell with-icon" onClick={() => nav.push({ name: 'account', id: a.id })}>
              <CategoryIcon category={{ icon: ACCOUNT_ICON[a.kind] ?? '👛', color: a.kind === 'savings' ? '#34C759' : '#007AFF' }} />
              <span className="main">
                <span className="title ellipsis">{a.name}</span>
                <span className="sub">{a.kind === 'savings' ? 'Savings' : a.kind === 'card' ? 'Card / bank' : a.kind === 'cash' ? 'Cash' : 'Other'}</span>
              </span>
              <span className="num">{formatKRW(s.balances.get(a.id) ?? 0)}</span>
              <Chevron />
            </button>
          ))}
          <div className="cell">
            <span className="main">
              <span className="title headline">Total balance</span>
              {hasSavings && <span className="sub">Savings not included</span>}
            </span>
            <span className="num headline">{formatKRW(total)}</span>
          </div>
        </div>
      </Section>
    </Page>
  );
}

const KINDS: Array<{ value: AccountKind; label: string }> = [
  { value: 'card', label: 'Card' },
  { value: 'savings', label: 'Savings' },
  { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
];

export function AccountEdit({ id }: { id?: ID }) {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const existing = id ? s.accountById.get(id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(existing?.kind ?? 'card');
  const [opening, setOpening] = useState(existing?.openingBalance ?? 0);
  // New accounts start from today's balance; existing ones keep whatever was set.
  const [openingDate, setOpeningDate] = useState(existing ? (existing.openingDate ?? '') : todayISO());
  const valid = name.trim().length > 0;
  const balance = id ? (s.balances.get(id) ?? 0) : opening;

  const save = async () => {
    if (!valid) return;
    await saveAccount({ id, name: name.trim(), kind, openingBalance: opening, openingDate: openingDate || undefined });
    nav.pop();
  };

  const remove = async () => {
    if (!existing) return;
    if (s.accounts.length <= 1) {
      ui.toast('You need at least one account');
      return;
    }
    const used = await accountUsage(existing.id);
    const others = s.accounts.filter((a) => a.id !== existing.id);
    if (used === 0) {
      if (!(await ui.confirm({ title: `Delete “${existing.name}”?`, confirm: 'Delete account', destructive: true }))) return;
      nav.pop();
      await deleteAccount(existing.id);
      return;
    }
    const choice = await ui.actionSheet({
      title: `Delete “${existing.name}”?`,
      message: `It has ${used} ${used === 1 ? 'entry' : 'entries'}. Move them to another account, or delete them too.`,
      options: [
        ...others.map((a) => ({ label: `Move to ${a.name}`, value: a.id })),
        { label: `Delete account and ${used} ${used === 1 ? 'entry' : 'entries'}`, value: '__delete', destructive: true },
      ],
    });
    if (!choice) return;
    nav.pop();
    await deleteAccount(existing.id, choice === '__delete' ? undefined : choice);
  };

  return (
    <Page title={existing ? 'Edit account' : 'New account'} noTabbar right={<button className="nav-btn bold" disabled={!valid} onClick={save}>{existing ? 'Save' : 'Add'}</button>}>
      <Section>
        <div className="group">
          <label className="cell">
            <input className="cell-input left" placeholder="Account name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus={!existing} />
          </label>
        </div>
      </Section>
      <Section header="Type" footer={kind === 'savings' ? 'Money moved here counts as saved, and can be assigned to goals.' : undefined}>
        <Segmented value={kind} options={KINDS} onChange={setKind} />
      </Section>
      <Section
        header="Starting balance"
        footer={
          (openingDate
            ? `What your bank showed on ${formatShortDate(openingDate, openingDate.slice(0, 4) !== todayISO().slice(0, 4))}. Entries before that day are already in it, so they don’t change the balance (loans still count as owed).`
            : 'Counted before all your entries. Set a date if you copied it from your bank on a specific day.') + (existing ? ` Current balance: ${formatKRW(balance)}.` : '')
        }
      >
        <div className="group">
          <button
            className="cell"
            onClick={async () => {
              const v = await ui.promptAmount({ title: 'Starting balance', initial: Math.abs(opening), allowZero: true });
              if (v !== undefined && v !== null) setOpening(opening < 0 ? -v : v);
            }}
          >
            <span className="main">Amount</span>
            <span className="num">{formatKRW(opening)}</span>
            <Chevron />
          </button>
          <label className="cell">
            <span className="main">Balance on</span>
            <input className="cell-input" type="date" value={openingDate} max={todayISO()} onChange={(e) => setOpeningDate(e.target.value)} style={{ maxWidth: 160 }} />
            {openingDate && (
              <button
                className="tint subhead"
                onClick={(e) => {
                  e.preventDefault();
                  setOpeningDate('');
                }}
              >
                Clear
              </button>
            )}
          </label>
          <label className="cell">
            <span className="main">Negative (e.g. card debt)</span>
            <input type="checkbox" {...{ switch: '' }} checked={opening < 0} onChange={(e) => setOpening(e.target.checked ? -Math.abs(opening) : Math.abs(opening))} style={{ width: 20, height: 20 }} />
          </label>
        </div>
      </Section>
      {existing && (
        <Section>
          <div className="group">
            <button className="cell destructive" onClick={remove}>Delete account</button>
          </div>
        </Section>
      )}
    </Page>
  );
}

// ---------- Categories ----------

function CategoryItem({ c, editing, onOpen }: { c: Category; editing: boolean; onOpen: () => void }) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={c} dragListener={false} dragControls={controls} className="cell-wrap" style={{ position: 'relative', listStyle: 'none' }} whileDrag={{ scale: 1.03, boxShadow: '0 8px 24px rgba(0,0,0,0.18)', zIndex: 5 }}>
      <button className="cell with-icon" onClick={onOpen}>
        <CategoryIcon category={c} />
        <span className="main title ellipsis">{c.name}</span>
        {editing ? (
          <span className="drag-handle" onPointerDown={(e) => { e.stopPropagation(); controls.start(e); }} aria-label="Reorder">
            <IconGrip />
          </span>
        ) : (
          <Chevron />
        )}
      </button>
    </Reorder.Item>
  );
}

function CategoryList({ kind, editing }: { kind: CategoryKind; editing: boolean }) {
  const s = useStore();
  const nav = useNav();
  const source = kind === 'expense' ? s.expenseCategories : s.incomeCategories;
  const [items, setItems] = useState(source);
  useEffect(() => setItems(source), [source]);
  return (
    <Reorder.Group
      as="div"
      axis="y"
      values={items}
      onReorder={setItems}
      className="group"
      style={{ padding: 0, margin: 0, overflow: editing ? 'visible' : 'hidden' }}
      onPointerUp={() => editing && void reorder('categories', [...items, ...(kind === 'expense' ? s.incomeCategories : s.expenseCategories)].map((c) => c.id))}
    >
      {items.map((c) => (
        <CategoryItem key={c.id} c={c} editing={editing} onOpen={() => nav.push({ name: 'category', id: c.id, kind })} />
      ))}
    </Reorder.Group>
  );
}

export function Categories() {
  const nav = useNav();
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [editing, setEditing] = useState(false);
  return (
    <Page title="Categories" right={<button className={`nav-btn${editing ? ' bold' : ''}`} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Reorder'}</button>}>
      <Segmented value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Expenses' }, { value: 'income', label: 'Income' }]} />
      <div style={{ height: 16 }} />
      <Section footer={editing ? 'Drag the handles to reorder. The order is used on the entry keypad.' : 'Tap a category to rename, recolor or delete it.'}>
        <CategoryList key={kind} kind={kind} editing={editing} />
      </Section>
      <Section>
        <div className="group">
          <button className="cell action" onClick={() => nav.push({ name: 'category', kind })}>
            Add {kind === 'expense' ? 'expense' : 'income'} category
          </button>
        </div>
      </Section>
    </Page>
  );
}

export function CategoryEdit({ id, kind }: { id?: ID; kind: CategoryKind }) {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const existing = id ? s.categoryById.get(id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? EMOJI_CHOICES[0]!);
  const [color, setColor] = useState(existing?.color ?? COLOR_CHOICES[1]!);
  const valid = name.trim().length > 0;

  const save = async () => {
    if (!valid) return;
    await saveCategory({ id, name: name.trim(), icon, color, kind: existing?.kind ?? kind });
    nav.pop();
  };

  const remove = async () => {
    if (!existing) return;
    const used = await categoryUsage(existing.id);
    const siblings = s.categories.filter((c) => c.kind === existing.kind && c.id !== existing.id);
    if (used === 0) {
      if (!(await ui.confirm({ title: `Delete “${existing.name}”?`, confirm: 'Delete category', destructive: true }))) return;
      nav.pop();
      await deleteCategory(existing.id);
      return;
    }
    const choice = await ui.actionSheet({
      title: `Delete “${existing.name}”?`,
      message: `${used} ${used === 1 ? 'entry uses' : 'entries use'} it. Choose where they go.`,
      options: [...siblings].sort((a, b) => Number(b.name.startsWith('Other')) - Number(a.name.startsWith('Other'))).slice(0, 6).map((c) => ({ label: `Move to ${c.icon} ${c.name}`, value: c.id })),
    });
    if (!choice) return;
    nav.pop();
    await deleteCategory(existing.id, choice);
  };

  return (
    <Page title={existing ? 'Edit category' : 'New category'} noTabbar right={<button className="nav-btn bold" disabled={!valid} onClick={save}>{existing ? 'Save' : 'Add'}</button>}>
      <div style={{ display: 'grid', placeItems: 'center', margin: '4px 0 20px' }}>
        <span className="icon-badge" style={{ width: 72, height: 72, borderRadius: 36, fontSize: 36, background: `color-mix(in srgb, ${color} 22%, transparent)` }}>{icon}</span>
      </div>
      <Section>
        <div className="group">
          <label className="cell">
            <input className="cell-input left" placeholder="Category name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoFocus={!existing} />
          </label>
        </div>
      </Section>
      <Section header="Color">
        <div className="group swatches">
          {COLOR_CHOICES.map((c) => (
            <button key={c} className={`swatch${c === color ? ' on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
          ))}
        </div>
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
      {existing && (
        <Section>
          <div className="group">
            <button className="cell destructive" onClick={remove}>Delete category</button>
          </div>
        </Section>
      )}
    </Page>
  );
}
