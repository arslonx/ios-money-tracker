import { useMemo, useState } from 'react';
import { formatDayHeading } from '../domain/dates';
import { groupByDay } from '../domain/ledger';
import { formatKRW } from '../domain/money';
import type { Transaction } from '../domain/types';
import { useStore } from '../state/store';
import { TxRow } from './TxRow';

const PAGE = 40;

export function TxGroupedList({ txs }: { txs: Transaction[] }) {
  const s = useStore();
  const groups = useMemo(() => groupByDay(txs), [txs]);
  const [limit, setLimit] = useState(PAGE);
  return (
    <>
      {groups.slice(0, limit).map((g) => (
        <section className="section" key={g.date} style={{ marginBottom: 20 }}>
          <div className="day-header">
            <span className="d">{formatDayHeading(g.date, s.today)}</span>
            <span className="num">
              {g.income > 0 && <span className="pos">{formatKRW(g.income, { sign: true })} </span>}
              {g.expense > 0 && <span>-{formatKRW(g.expense)}</span>}
            </span>
          </div>
          <div className="group">
            {g.items.map((t) => (
              <TxRow key={t.id} tx={t} />
            ))}
          </div>
        </section>
      ))}
      {groups.length > limit && (
        <button className="btn secondary" onClick={() => setLimit((l) => l + PAGE)}>
          Show older
        </button>
      )}
    </>
  );
}

export function TxSummary({ txs }: { txs: Transaction[] }) {
  let spent = 0;
  let income = 0;
  for (const t of txs) {
    if (t.type === 'expense') spent += t.amount;
    else if (t.type === 'income') income += t.amount;
  }
  return (
    <div className="footnote muted num" style={{ padding: '0 4px 12px' }}>
      {txs.length} {txs.length === 1 ? 'entry' : 'entries'}
      {spent > 0 && ` · Spent ${formatKRW(spent)}`}
      {income > 0 && ` · Income ${formatKRW(income)}`}
    </div>
  );
}
