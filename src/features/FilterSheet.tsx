import type { TxFilter } from '../domain/ledger';
import { parseKRW } from '../domain/money';
import type { ID, TxType } from '../domain/types';
import { useStore } from '../state/store';
import { Section } from '../ui/bits';
import { Sheet } from '../ui/Sheet';

const TYPES: Array<{ value: TxType; label: string }> = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'debt', label: 'Lend/Borrow' },
];

function toggle<T>(list: T[] | undefined, v: T): T[] {
  const l = list ?? [];
  return l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
}

export function FilterSheet({ open, filter, onChange, onClose }: { open: boolean; filter: TxFilter; onChange: (f: TxFilter) => void; onClose: () => void }) {
  const s = useStore();
  const set = (patch: Partial<TxFilter>) => onChange({ ...filter, ...patch });
  const amountInput = (key: 'minAmount' | 'maxAmount', placeholder: string) => (
    <input
      className="cell-input"
      inputMode="numeric"
      placeholder={placeholder}
      value={filter[key] !== undefined ? filter[key]!.toLocaleString('en-US') : ''}
      onChange={(e) => set({ [key]: e.target.value ? (parseKRW(e.target.value) ?? filter[key]) : undefined })}
    />
  );
  const catPills = (ids: ID[]) =>
    ids.map((id) => {
      const c = s.categoryById.get(id)!;
      return (
        <button key={id} className={`pill${filter.categoryIds?.includes(id) ? ' on' : ''}`} onClick={() => set({ categoryIds: toggle(filter.categoryIds, id) })}>
          {c.icon} {c.name}
        </button>
      );
    });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filters"
      left={
        <button className="nav-btn" onClick={() => onChange({ text: filter.text })}>
          Reset
        </button>
      }
      right={
        <button className="nav-btn bold" onClick={onClose}>
          Done
        </button>
      }
    >
      <Section header="Type">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {TYPES.map((t) => (
            <button key={t.value} className={`pill${filter.types?.includes(t.value) ? ' on' : ''}`} onClick={() => set({ types: toggle(filter.types, t.value) })}>
              {t.label}
            </button>
          ))}
        </div>
      </Section>
      <Section header="Category">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {catPills(s.expenseCategories.map((c) => c.id))}
          {catPills(s.incomeCategories.map((c) => c.id))}
        </div>
      </Section>
      <Section header="Account">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {s.accounts.map((a) => (
            <button key={a.id} className={`pill${filter.accountIds?.includes(a.id) ? ' on' : ''}`} onClick={() => set({ accountIds: toggle(filter.accountIds, a.id) })}>
              {a.name}
            </button>
          ))}
        </div>
      </Section>
      <Section header="Date">
        <div className="group">
          <label className="cell">
            <span className="main">From</span>
            <input className="cell-input" type="date" value={filter.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} />
          </label>
          <label className="cell">
            <span className="main">To</span>
            <input className="cell-input" type="date" value={filter.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} />
          </label>
        </div>
      </Section>
      <Section header="Amount (₩)">
        <div className="group">
          <label className="cell">
            <span className="main">Min</span>
            {amountInput('minAmount', 'Any')}
          </label>
          <label className="cell">
            <span className="main">Max</span>
            {amountInput('maxAmount', 'Any')}
          </label>
        </div>
      </Section>
    </Sheet>
  );
}
