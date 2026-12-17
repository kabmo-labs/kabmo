/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import { BackupSettings } from '@/client/components/settings/categories/backup-settings';

interface StorageReport {
  dataDir: string;
  dbBytes: number;
  walBytes: number;
  orphanBlobs: { count: number; bytes: number };
  groups: Array<{ name: string; bytes: number; files: number; protected?: boolean }>;
  topSessions: Array<{ session: string; bytes: number }>;
  prunes: Array<{ id: number; store: string; removedCount: number; removedBytes: number; createdAt: number }>;
}

type RetentionStore = 'change-blobs-orphan' | 'wiki' | 'marketplace';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Settings → Storage: disk report, guarded retention, compaction and backup. */
export function StorageSettings() {
  const [report, setReport] = useState<StorageReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [store, setStore] = useState<RetentionStore>('change-blobs-orphan');
  const [olderThanDays, setOlderThanDays] = useState('30');
  const [plan, setPlan] = useState<{ files: string[]; bytes: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/storage');
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to read storage.');
      setReport(body as StorageReport);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = useCallback(async (payload: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      const response = await fetch('/api/storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The storage action failed.');
      if (payload.action === 'prune-preview') setPlan(body.plan);
      else if (body.report) setReport(body.report as StorageReport);
      setMessage(done);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }, []);

  const days = Number(olderThanDays);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <p className="text-[11px] leading-relaxed text-ink/60">
        Where the data directory spends space, plus opt-in pruning for regenerable caches and unreferenced change-journal blobs.
      </p>
      {error && <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>}
      {message && <p className="text-[11px] text-ink/60">{message}</p>}

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="flex items-center justify-between border-b border-ink/10 px-4 py-3">
          <h4 className="text-sm font-semibold text-ink">Disk use</h4>
          <button type="button" onClick={() => void load()} className="text-[11px] text-ink/60">Rescan</button>
        </header>
        {!report ? (
          <p className="px-4 py-6 text-[11px] text-ink/60">Reading the data directory…</p>
        ) : (
          <div className="space-y-2 p-4 text-[11px] text-ink/75">
            <div className="font-mono text-[10px] text-ink/50">{report.dataDir}</div>
            <div className="flex justify-between"><span>Database</span><span>{formatBytes(report.dbBytes)}</span></div>
            <div className="flex justify-between"><span>WAL</span><span>{formatBytes(report.walBytes)}</span></div>
            <div className="flex justify-between"><span>Orphan blobs</span><span>{report.orphanBlobs.count} · {formatBytes(report.orphanBlobs.bytes)}</span></div>
            {report.groups.map((group) => (
              <div key={group.name} className="flex justify-between">
                <span>{group.name}{group.protected ? ' (protected)' : ''}</span>
                <span>{formatBytes(group.bytes)} · {group.files} files</span>
              </div>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={() => void run({ action: 'compact' }, 'Database compacted.')}
              className="mt-2 rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink disabled:opacity-50"
            >
              Compact database
            </button>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Retention</header>
        <div className="space-y-2 p-4 text-[11px] text-ink/75">
          <div className="flex flex-wrap gap-2">
            {(['change-blobs-orphan', 'wiki', 'marketplace'] as RetentionStore[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => { setStore(id); setPlan(null); }}
                className={`rounded-md border px-2 py-1 text-[11px] ${store === id ? 'border-ink/40 bg-ink/5 text-ink' : 'border-ink/15 text-ink/65'}`}
              >
                {id === 'change-blobs-orphan' ? 'Orphan blobs' : id}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2">
            Older than
            <input
              aria-label="Older than days"
              type="number"
              min="1"
              value={olderThanDays}
              onInput={(event) => setOlderThanDays(event.currentTarget.value)}
              className="w-20 rounded-md border border-ink/15 bg-paper px-2 py-1 text-xs text-ink"
            />
            days (ignored for orphan blobs)
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void run({ action: 'prune-preview', store, olderThanDays: Number.isFinite(days) && days > 0 ? days : undefined }, 'Preview ready.')}
              className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink disabled:opacity-50"
            >
              Preview
            </button>
            <button
              type="button"
              disabled={busy || !plan}
              onClick={() => void run({ action: 'prune-apply', store, olderThanDays: Number.isFinite(days) && days > 0 ? days : undefined }, 'Pruned.')}
              className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink disabled:opacity-50"
            >
              Delete {plan ? `${plan.files.length} files` : ''}
            </button>
          </div>
          {plan && (
            <p className="text-[11px] text-ink/60">
              Preview: {plan.files.length} files, {formatBytes(plan.bytes)}. Nothing has been deleted yet.
            </p>
          )}
          {report && report.prunes.length > 0 && (
            <ul className="border-t border-ink/10 pt-2">
              {report.prunes.map((entry) => (
                <li key={entry.id} className="text-[10px] text-ink/55">
                  {entry.store}: removed {entry.removedCount} files ({formatBytes(entry.removedBytes)})
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <BackupSettings />
    </div>
  );
}
