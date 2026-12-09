import { useMemo } from 'react';
import { filterTransactions, sortTxDesc, type TxFilter } from '../domain/ledger';
import { formatShortDate } from '../domain/dates';
import { useStore } from '../state/store';
import { Empty } from '../ui/bits';
import { Page } from '../ui/Page';
import { TxGroupedList, TxSummary } from '../ui/TxGroupedList';

export function TxList({ title, filter }: { title: string; filter: TxFilter }) {
  const s = useStore();
  const txs = useMemo(() => filterTransactions(s.transactions, filter).sort(sortTxDesc), [s.transactions, filter]);
  const range = filter.from && filter.to ? `${formatShortDate(filter.from)} – ${formatShortDate(filter.to)}` : undefined;
  return (
    <Page title={title}>
      {range && <div className="subhead muted" style={{ padding: '0 4px 4px' }}>{range}</div>}
      {txs.length ? (
        <>
          <TxSummary txs={txs} />
          <TxGroupedList txs={txs} />
        </>
      ) : (
        <Empty emoji="🗂️" title="Nothing here">No entries match.</Empty>
      )}
    </Page>
  );
}
