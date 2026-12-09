import { useRef, useState } from 'react';
import { eraseAll, exportAll, replaceAll, setMeta } from '../db/repo';
import { backupFileName, backupSummary, buildBackup, validateBackup, type BackupFile } from '../domain/backup';
import { formatShortDate } from '../domain/dates';
import { useStore } from '../state/store';
import { useUI } from '../state/ui';
import { Section } from '../ui/bits';
import { useNav } from '../ui/nav';
import { Page } from '../ui/Page';
import { Sheet } from '../ui/Sheet';

async function shareOrDownload(file: File): Promise<boolean> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return true;
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function Backup() {
  const s = useStore();
  const ui = useUI();
  const nav = useNav();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);
  const lastBackup = s.meta.get('lastBackupAt') as number | undefined;

  const doExport = async () => {
    setBusy(true);
    try {
      const now = new Date();
      const json = JSON.stringify(buildBackup(await exportAll(), now));
      const ok = await shareOrDownload(new File([json], backupFileName(now), { type: 'application/json' }));
      if (ok) {
        await setMeta('lastBackupAt', now.getTime());
        ui.toast('Backup ready');
      }
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      await ui.actionSheet({ title: 'Can’t read this file', message: 'It isn’t valid JSON. Pick a file exported from this app.', options: [] });
      return;
    }
    const result = validateBackup(raw);
    if (!result.ok) {
      await ui.actionSheet({ title: 'This backup can’t be restored', message: result.errors.slice(0, 3).join(' '), options: [] });
      return;
    }
    setPending(result.backup);
  };

  const doImport = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await replaceAll(pending.data);
      setPending(null);
      ui.toast('Backup restored');
      nav.pop();
    } finally {
      setBusy(false);
    }
  };

  const erase = async () => {
    const ok = await ui.confirm({ title: 'Erase all data?', message: 'Every entry, account, goal and setting on this iPhone will be deleted. This can’t be undone.', confirm: 'Erase everything', destructive: true });
    if (!ok) return;
    const sure = await ui.confirm({ title: 'Are you sure?', message: 'Consider making a backup first.', confirm: 'Yes, erase', destructive: true });
    if (!sure) return;
    await eraseAll();
    location.reload();
  };

  const summary = pending ? backupSummary(pending.data) : null;

  return (
    <Page title="Backup & restore" noTabbar>
      <Section
        header="Back up"
        footer={`${lastBackup ? `Last backup: ${new Date(lastBackup).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}. ` : ''}Choose “Save to Files” (iCloud Drive is a good spot). iOS can clear web app data, so back up about once a month.`}
      >
        <div className="group">
          <button className="cell action" disabled={busy} onClick={doExport}>
            Export backup…
          </button>
        </div>
      </Section>
      <Section header="Restore" footer="Restoring replaces everything currently in the app with the backup’s contents.">
        <div className="group">
          <button className="cell action" onClick={() => fileRef.current?.click()}>
            Import backup…
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </Section>
      <Section>
        <div className="group">
          <button className="cell destructive" onClick={erase}>Erase all data</button>
        </div>
      </Section>

      <Sheet open={pending !== null} onClose={() => setPending(null)} title="Restore this backup?" className="white">
        {summary && pending && (
          <>
            <p className="subhead muted" style={{ textAlign: 'center', marginBottom: 16 }}>
              Made {new Date(pending.exportedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
            <div className="group" style={{ marginBottom: 16 }}>
              {[
                ['Entries', summary.transactions],
                ['Accounts', summary.accounts],
                ['Categories', summary.categories],
                ['Goals', summary.goals],
                ['People (lent/borrowed)', summary.debts],
              ].map(([k, v]) => (
                <div className="cell" key={k as string}>
                  <span className="main">{k}</span>
                  <span className="value num">{v}</span>
                </div>
              ))}
              {summary.from && summary.to && (
                <div className="cell">
                  <span className="main">Dates</span>
                  <span className="value">{formatShortDate(summary.from, true)} – {formatShortDate(summary.to, true)}</span>
                </div>
              )}
            </div>
            <p className="footnote" style={{ color: 'var(--red)', textAlign: 'center', marginBottom: 16 }}>
              Your current {s.transactions.length} {s.transactions.length === 1 ? 'entry' : 'entries'} will be replaced.
            </p>
            <div className="btn-row">
              <button className="btn secondary" onClick={() => setPending(null)}>Cancel</button>
              <button className="btn" disabled={busy} onClick={doImport}>Restore</button>
            </div>
          </>
        )}
      </Sheet>
    </Page>
  );
}
