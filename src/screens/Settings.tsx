import { useEffect, useState } from 'react';
import { setMeta } from '../db/repo';
import { debtSummary } from '../domain/debts';
import { formatKRW } from '../domain/money';
import { periodLabel } from '../domain/period';
import { useStore } from '../state/store';
import { Chevron, GlyphBadge, Section } from '../ui/bits';
import { IconCalendar, IconCard, IconCheck, IconChart, IconList, IconPeople } from '../ui/icons';
import { useNav } from '../ui/nav';
import { Page } from '../ui/Page';

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

function usePersisted(): boolean | null {
  const [p, setP] = useState<boolean | null>(null);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setP);
  }, []);
  return p;
}

export function Settings() {
  const s = useStore();
  const nav = useNav();
  const persisted = usePersisted();
  const debts = debtSummary(s.debts, s.transactions);
  const lastBackup = s.meta.get('lastBackupAt') as number | undefined;
  const openDebts = debts.lines.filter((l) => !l.settled).length;

  return (
    <Page title="Settings" large>
      <Section>
        <div className="group">
          <button className="cell with-icon" onClick={() => nav.push({ name: 'accounts' })}>
            <GlyphBadge color="var(--blue)"><IconCard /></GlyphBadge>
            <span className="main">Accounts</span>
            <span className="value">{s.accounts.length}</span>
            <Chevron />
          </button>
          <button className="cell with-icon" onClick={() => nav.push({ name: 'categories' })}>
            <GlyphBadge color="var(--orange)"><IconList /></GlyphBadge>
            <span className="main">Categories</span>
            <span className="value">{s.categories.length}</span>
            <Chevron />
          </button>
          <button className="cell with-icon" onClick={() => nav.push({ name: 'budgets' })}>
            <GlyphBadge color="var(--green)"><IconChart /></GlyphBadge>
            <span className="main">Budgets</span>
            <span className="value">{s.budgets.length || 'Off'}</span>
            <Chevron />
          </button>
          <button className="cell with-icon" onClick={() => nav.push({ name: 'debts' })}>
            <GlyphBadge color="var(--indigo)"><IconPeople /></GlyphBadge>
            <span className="main">Lent & borrowed</span>
            <span className="value">{openDebts ? `${openDebts} open` : ''}</span>
            <Chevron />
          </button>
        </div>
      </Section>

      <Section footer={`Your budget month runs ${periodLabel(s.period)}. Stats, budgets and suggestions all use it.`}>
        <div className="group">
          <button className="cell with-icon" onClick={() => nav.push({ name: 'payday' })}>
            <GlyphBadge color="var(--red)"><IconCalendar /></GlyphBadge>
            <span className="main">Month starts on</span>
            <span className="value">the {ordinal(s.payday)}</span>
            <Chevron />
          </button>
        </div>
      </Section>

      <Section
        footer={
          persisted === false
            ? 'iOS hasn’t promised to keep this app’s data. Keep regular backups — and keep the app on your Home Screen.'
            : 'Everything is stored only on this iPhone. Nothing is sent anywhere.'
        }
      >
        <div className="group">
          <button className="cell with-icon" onClick={() => nav.push({ name: 'backup' })}>
            <GlyphBadge color="var(--teal)">💾</GlyphBadge>
            <span className="main">
              <span className="title">Backup & restore</span>
              <span className="sub">{lastBackup ? `Last backup ${new Date(lastBackup).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : 'Never backed up'}</span>
            </span>
            <Chevron />
          </button>
          <div className="cell with-icon">
            <GlyphBadge color={persisted ? 'var(--green)' : 'var(--label-3)'}>{persisted ? <IconCheck /> : '!'}</GlyphBadge>
            <span className="main">Storage</span>
            <span className="value">{persisted === null ? '…' : persisted ? 'Persistent' : 'Not guaranteed'}</span>
          </div>
        </div>
      </Section>

      <Section footer="Won · made for one person and one iPhone. All amounts in Korean won.">
        <div className="group">
          <div className="cell">
            <span className="main">
              <span className="title">Version</span>
              <span className="sub">Build {__APP_BUILD__}</span>
            </span>
            <span className="value">{__APP_VERSION__}</span>
          </div>
          <button className="cell" onClick={() => nav.push({ name: 'kbdTest' })}>
            <span className="main">Keyboard speed test</span>
            <Chevron />
          </button>
          <div className="cell">
            <span className="main">Entries</span>
            <span className="value num">{s.transactions.length.toLocaleString('en-US')}</span>
          </div>
          {debts.owedToMe + debts.iOwe > 0 && (
            <div className="cell">
              <span className="main">Net lent</span>
              <span className="value num">{formatKRW(debts.owedToMe - debts.iOwe, { sign: true })}</span>
            </div>
          )}
        </div>
      </Section>
    </Page>
  );
}

export function PaydayPicker() {
  const s = useStore();
  const nav = useNav();
  return (
    <Page title="Month starts on" noTabbar>
      <Section footer="Pick your payday. A day like the 10th gives budget months of Dec 10 – Jan 9.">
        <div className="group">
          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
            <button
              key={d}
              className="cell"
              onClick={async () => {
                await setMeta('payday', d);
                nav.pop();
              }}
            >
              <span className="main">The {ordinal(d)}</span>
              {d === s.payday && <IconCheck style={{ width: 18, height: 18, color: 'var(--blue)' }} />}
            </button>
          ))}
        </div>
      </Section>
    </Page>
  );
}
