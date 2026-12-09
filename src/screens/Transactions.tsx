import { useMemo, useState } from 'react';
import { FilterSheet } from '../features/FilterSheet';
import { addMonths, daysInMonth, formatDayHeading, MONTHS_SHORT, parseISO, toISO, weekday, WEEKDAYS_SHORT } from '../domain/dates';
import { dailyExpenseTotals, filterTransactions, isFilterActive, sortTxDesc, type TxFilter } from '../domain/ledger';
import { formatCompactKRW, formatKRW } from '../domain/money';
import { txSearchText, useStore } from '../state/store';
import { useUI } from '../state/ui';
import { Empty } from '../ui/bits';
import { IconFilter, IconSearch, IconX } from '../ui/icons';
import { Page } from '../ui/Page';
import { Segmented } from '../ui/Segmented';
import { Sheet } from '../ui/Sheet';
import { TxGroupedList, TxSummary } from '../ui/TxGroupedList';
import { TxRow } from '../ui/TxRow';

export function Transactions() {
  const s = useStore();
  const ui = useUI();
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [filter, setFilter] = useState<TxFilter>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const active = isFilterActive(filter);
  const searching = Boolean(filter.text?.trim()) || active;

  const results = useMemo(
    () => filterTransactions(s.transactions, filter, (t) => txSearchText(s, t)).sort(sortTxDesc),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.transactions, s.categories, s.accounts, s.debts, s.goals, filter],
  );

  return (
    <Page
      title="Transactions"
      large
      right={
        <button className="nav-btn" onClick={() => setFilterOpen(true)} aria-label="Filters" style={active ? { background: 'var(--blue)', color: '#fff', minWidth: 36, minHeight: 32, borderRadius: 16 } : undefined}>
          <IconFilter />
        </button>
      }
    >
      <div className="search" style={{ marginBottom: 10 }}>
        <IconSearch />
        <input type="search" placeholder="Search notes, categories, people" value={filter.text ?? ''} onChange={(e) => setFilter({ ...filter, text: e.target.value })} enterKeyHint="search" />
        {filter.text && (
          <button className="clear" aria-label="Clear" onClick={() => setFilter({ ...filter, text: '' })}>
            <IconX />
          </button>
        )}
      </div>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'list', label: 'List' },
          { value: 'calendar', label: 'Calendar' },
        ]}
      />
      <div style={{ height: 16 }} />

      {view === 'calendar' ? (
        <CalendarView />
      ) : s.transactions.length === 0 ? (
        <Empty emoji="🧾" title="No transactions yet" action={<button className="btn small" onClick={() => ui.openEntry()}>Add your first</button>}>
          Everything you log shows up here, grouped by day.
        </Empty>
      ) : results.length === 0 ? (
        <Empty emoji="🔍" title="No matches" action={<button className="btn small secondary" onClick={() => setFilter({})}>Clear search</button>}>
          Try a different word or fewer filters.
        </Empty>
      ) : (
        <>
          {searching && <TxSummary txs={results} />}
          <TxGroupedList txs={results} />
        </>
      )}
      <FilterSheet open={filterOpen} filter={filter} onChange={setFilter} onClose={() => setFilterOpen(false)} />
    </Page>
  );
}

function CalendarView() {
  const s = useStore();
  const ui = useUI();
  const t = parseISO(s.today);
  const [ym, setYm] = useState({ y: t.y, m: t.m });
  const [day, setDay] = useState<string | null>(null);

  const first = toISO(ym.y, ym.m, 1);
  const last = toISO(ym.y, ym.m, daysInMonth(ym.y, ym.m));
  const totals = useMemo(() => dailyExpenseTotals(s.transactions, first, last), [s.transactions, first, last]);
  const max = Math.max(1, ...totals.values());
  const monthTotal = [...totals.values()].reduce((a, b) => a + b, 0);
  const lead = (weekday(first) + 6) % 7; // weeks start Monday
  const dayTxs = useMemo(() => (day ? s.transactions.filter((x) => x.date === day).sort(sortTxDesc) : []), [day, s.transactions]);
  const isCurrentMonth = ym.y === t.y && ym.m === t.m;

  return (
    <>
      <div className="cal-head">
        <button className="nav-btn" onClick={() => setYm(addMonths(ym.y, ym.m, -1))} aria-label="Previous month">
          ‹
        </button>
        <button className="headline" onClick={() => setYm({ y: t.y, m: t.m })} style={{ textAlign: 'center' }}>
          {MONTHS_SHORT[ym.m - 1]} {ym.y}
          <div className="caption muted num" style={{ fontWeight: 400 }}>Spent {formatKRW(monthTotal)}</div>
        </button>
        <button className="nav-btn" onClick={() => setYm(addMonths(ym.y, ym.m, 1))} disabled={isCurrentMonth} aria-label="Next month">
          ›
        </button>
      </div>
      <div className="cal-grid">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <div key={d} className="cal-dow">
            {WEEKDAYS_SHORT[d]![0]}
          </div>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <div key={`e${i}`} />
        ))}
        {Array.from({ length: daysInMonth(ym.y, ym.m) }, (_, i) => {
          const iso = toISO(ym.y, ym.m, i + 1);
          const total = totals.get(iso) ?? 0;
          const cls = ['cal-day', iso === s.today && 'today', i + 1 === s.payday && 'payday', iso > s.today && 'future'].filter(Boolean).join(' ');
          return (
            <button key={iso} className={cls} onClick={() => setDay(iso)} aria-label={`${iso}, spent ${formatKRW(total)}`}>
              <span className="heat" style={{ ['--heat' as string]: total ? (0.06 + (total / max) * 0.22).toFixed(3) : 0 }} />
              <span className="n">{i + 1}</span>
              {total > 0 && <span className="s num">{formatCompactKRW(total).replace('₩', '')}</span>}
            </button>
          );
        })}
      </div>
      <p className="footnote muted" style={{ padding: '10px 4px' }}>
        <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: 3, background: 'var(--green)', marginRight: 6, verticalAlign: 'middle' }} />
        Payday · tap a day to see its entries
      </p>

      <Sheet
        open={day !== null}
        onClose={() => setDay(null)}
        title={day ? formatDayHeading(day, s.today) : ''}
        right={
          <button
            className="nav-btn"
            onClick={() => {
              const d = day!;
              setDay(null);
              ui.openEntry({ date: d });
            }}
          >
            Add
          </button>
        }
      >
        {dayTxs.length ? (
          <>
            <TxSummary txs={dayTxs} />
            <div className="group">
              {dayTxs.map((x) => (
                <TxRow key={x.id} tx={x} swipe={false} />
              ))}
            </div>
          </>
        ) : (
          <Empty emoji="🌤️" title="Nothing logged">No spending on this day.</Empty>
        )}
      </Sheet>
    </>
  );
}
