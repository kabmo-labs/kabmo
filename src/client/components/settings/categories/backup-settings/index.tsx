/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useRef, useState } from 'preact/hooks';
import { CHECKBOX_CLASS } from '@/client/components/common/checkbox/style';

interface BackupManifest {
  kabmoVersion: string;
  createdAt: string;
  includes: { database: boolean; changeJournal: boolean; pluginData: boolean; secrets: boolean };
  files: Record<string, string>;
}

/** Settings → Storage → Backup: download an archive and inspect one before restoring. */
export function BackupSettings() {
  const [changes, setChanges] = useState(false);
  const [pluginData, setPluginData] = useState(false);
  const [secrets, setSecrets] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manifest, setManifest] = useState<BackupManifest | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const params = new URLSearchParams();
  if (changes) params.set('changes', '1');
  if (pluginData) params.set('pluginData', '1');
  if (secrets) params.set('secrets', '1');
  const downloadUrl = `/api/backup${params.size ? `?${params}` : ''}`;

  const inspect = useCallback(async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError('Choose a backup file first.');
      return;
    }
    try {
      const response = await fetch('/api/backup/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/gzip' },
        body: await file.arrayBuffer(),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The backup could not be inspected.');
      setManifest(data.manifest as BackupManifest);
      setNote(typeof data.restoreNote === 'string' ? data.restoreNote : null);
      setError(null);
    } catch (caught) {
      setManifest(null);
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  return (
    <section className="rounded-xl border border-ink/10 bg-paper">
      <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Backup &amp; restore</header>
      <div className="space-y-3 p-4 text-[11px] text-ink/75">
        <div className="flex flex-wrap gap-3">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className={CHECKBOX_CLASS} checked={changes} onChange={(e) => setChanges(e.currentTarget.checked)} />
            Change journal
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className={CHECKBOX_CLASS} checked={pluginData} onChange={(e) => setPluginData(e.currentTarget.checked)} />
            Plugin data
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className={CHECKBOX_CLASS} checked={secrets} onChange={(e) => setSecrets(e.currentTarget.checked)} />
            Secrets (auth, TLS, keys)
          </label>
        </div>
        {secrets && (
          <p className="text-[10px] text-ink/55">Secrets are excluded by default. Including them copies auth and key material into the archive.</p>
        )}
        <a href={downloadUrl} className="inline-block rounded-md border border-ink/20 px-3 py-1.5 text-xs font-medium text-ink">
          Download backup
        </a>
        <div className="border-t border-ink/10 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept=".gz,.tgz,application/gzip" aria-label="Backup file" className="text-[11px] text-ink/70" />
            <button type="button" onClick={() => void inspect()} className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink">
              Inspect backup
            </button>
          </div>
          {error && <p className="mt-2 rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>}
          {manifest && (
            <div className="mt-2 space-y-1 text-[11px] text-ink/75">
              <div>Version {manifest.kabmoVersion} · {new Date(manifest.createdAt).toLocaleString()} · {Object.keys(manifest.files).length} files</div>
              <div>Database: yes · Change journal: {manifest.includes.changeJournal ? 'yes' : 'no'} · Plugin data: {manifest.includes.pluginData ? 'yes' : 'no'} · Secrets: {manifest.includes.secrets ? 'yes' : 'no'}</div>
              {note && <p className="text-[10px] text-ink/55">{note}</p>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
