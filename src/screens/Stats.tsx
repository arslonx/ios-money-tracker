import { useMemo, useState } from 'react';
import { accountBalances, expenseByCategory, periodTotals } from '../domain/ledger';
import { formatKRW } from '../domain/money';
import { periodShortLabel, previousPeriods, type Period } from '../domain/period';
import { useStore } from '../state/store';
import { CategoryIcon, Chevron, Empty, Section } from '../ui/bits';
import { AreaLine, Donut, TrendBars, type DonutSlice } from '../ui/charts';
import { useNav } from '../ui/nav';
import { Page } from '../ui/Page';
import { PeriodSwitcher } from '../ui/widgets';

export function Stats() {
  const s = useStore();
  const nav = useNav();
  const [period, setPeriod] = useState<Period>(s.period);

  const byCat = useMemo(() => expenseByCategory(s.transactions, period), [s.transactions, period]);
  const spent = [...byCat.values()].reduce((a, b) => a + b, 0);
  const slices: DonutSlice[] = useMemo(
    () =>
      [...byCat]
        .map(([id, value]) => {
          const c = s.categoryById.get(id);
          return { id, value, label: c?.name ?? 'Uncategorized', color: c?.color ?? '#8E8E93' };
        })
        .sort((a, b) => b.value - a.value),
    [byCat, s.categoryById],
  );

  const range = useMemo(() => [...previousPeriods(period, 5, s.payday).reverse(), period], [period, s.payday]);
  const trend = useMemo(
    () =>
      range.map((p) => {
        const t = periodTotals(s.transactions, p, s.savingsIds);
        return { key: p.start, label: periodShortLabel(p), income: t.income, expense: t.expense };
      }),
    [range, s.transactions, s.savingsIds],
  );

  const savingsAccounts = useMemo(() => s.accounts.filter((a) => a.kind === 'savings'), [s.accounts]);
  const growth = useMemo(() => {
    const periods = [...previousPeriods(period, 11, s.payday).reverse(), period];
    return periods.map((p) => {
      const upTo = p.end < s.today ? p.end : s.today;
      const b = accountBalances(savingsAccounts, s.transactions, upTo);
      return { key: p.start, label: periodShortLabel(p), value: [...b.values()].reduce((x, y) => x + y, 0) };
    });
  }, [period, s.payday, s.today, savingsAccounts, s.transactions]);
  const hasGrowth = growth.some((g) => g.value !== 0);

  const openCategory = (id: string) =>
    nav.push({
      name: 'txList',
      title: s.categoryById.get(id)?.name ?? 'Uncategorized',
      filter: { types: ['expense'], categoryIds: id ? [id] : undefined, from: period.start, to: period.end },
    });

  return (
    <Page title="Stats" large>
      <PeriodSwitcher period={period} onChange={setPeriod} />

      <Section header="Where the money went" big>
        <div className="card">
          {spent === 0 ? (
            <Empty emoji="🍩" title="No spending yet">Expenses for this period will show up here.</Empty>
          ) : (
            <>
              <Donut slices={slices} total={spent} onSelect={openCategory} />
              <div className="chart-legend group" style={{ margin: '8px -16px -16px', borderRadius: '0 0 16px 16px' }}>
                {slices.map((sl) => (
                  <button key={sl.id} className="cell with-icon" onClick={() => openCategory(sl.id)}>
                    <CategoryIcon category={s.categoryById.get(sl.id)} />
                    <span className="main">
                      <span className="title ellipsis">{sl.label}</span>
                      <span className="sub">{Math.round((sl.value / spent) * 100)}%</span>
                    </span>
                    <span className="num">{formatKRW(sl.value)}</span>
                    <span className="legend-dot" style={{ background: sl.color }} />
                    <Chevron />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </Section>

      <Section header="Income vs spending" big footer="Tap a month to switch the whole page to it.">
        <div className="card">
          <TrendBars points={trend} selected={period.start} onSelect={(key) => setPeriod(range.find((p) => p.start === key)!)} />
        </div>
      </Section>

      <Section header="Savings growth" big>
        <div className="card">
          {hasGrowth ? (
            <AreaLine key={period.start} points={growth} caption="Savings balance" />
          ) : (
            <Empty emoji="🌱" title="Nothing saved yet">Move money to your savings account and watch it grow here.</Empty>
          )}
        </div>
      </Section>
    </Page>
  );
}
