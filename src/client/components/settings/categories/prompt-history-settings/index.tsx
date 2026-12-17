/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Settings → Prompt History: the cross-session list behind the composer's
 * compact ArrowUp recall and Ctrl+R picker. Search reuses the same token
 * matcher, and rows can be copied or removed without leaving the page.
 */

import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { Copy, History, Loader2, Search, Trash2 } from 'lucide-preact';
import { fetchPromptHistoryRecords } from '@/client/hooks/chat/composer/history-records';
import { searchPromptRecords } from '@/shared/lib/chat/composer/history-search';
import { copyToClipboard } from '@/client/hooks/ui/clipboard';
import type { PromptHistoryRecord } from '@/shared/types/prompt-history';

function formatWhen(createdAt: number): string {
  return new Date(createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function PromptHistorySettings() {
  const [records, setRecords] = useState<PromptHistoryRecord[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRecords(await fetchPromptHistoryRecords(null));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read the prompt history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const matches = useMemo(() => searchPromptRecords(records, query), [records, query]);

  const remove = useCallback(async (record: PromptHistoryRecord) => {
    setBusyId(record.id);
    try {
      const response = await fetch(`/api/chat/prompt-history?id=${record.id}`, { method: 'DELETE' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Could not delete that prompt.');
      setRecords((current) => current.filter((entry) => entry.id !== record.id));
      setError(null);
      setMessage('Prompt deleted.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete that prompt.');
    } finally {
      setBusyId(null);
    }
  }, []);

  const clearAll = useCallback(async () => {
    setBusyId(-1);
    try {
      const response = await fetch('/api/chat/prompt-history?all=1', { method: 'DELETE' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Could not clear the prompt history.');
      setRecords([]);
      setConfirmClear(false);
      setError(null);
      setMessage(`Cleared ${typeof body.removed === 'number' ? body.removed : 0} prompts.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not clear the prompt history.');
    } finally {
      setBusyId(null);
    }
  }, []);

  const copy = useCallback(async (text: string) => {
    const copied = await copyToClipboard(text);
    setMessage(copied ? 'Prompt copied.' : 'Could not copy the prompt.');
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <p className="text-[11px] leading-relaxed text-ink/60">
        Every prompt sent in a chat, newest first and deduplicated. The composer recalls these with ArrowUp and
        Ctrl+R; this page searches the same store across every session.
      </p>
      {error && (
        <p role="alert" className="rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-[11px] text-error-text">
          {error}
        </p>
      )}
      {message && <p className="text-[11px] text-ink/60">{message}</p>}

      <section className="rounded-xl border border-ink/10 bg-paper">
        <header className="flex flex-wrap items-center gap-2 border-b border-ink/10 px-4 py-3">
          <h4 className="mr-auto text-sm font-semibold text-ink">Recorded prompts</h4>
          {records.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="rounded-md border border-ink/15 px-2 py-1 text-[11px] text-ink/70"
            >
              Clear all
            </button>
          )}
          {confirmClear && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-ink/60">Delete all {records.length} prompts?</span>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void clearAll()}
                className="rounded-md border border-error/30 px-2 py-1 text-error-text disabled:opacity-50"
              >
                Confirm clear all
              </button>
              <button type="button" onClick={() => setConfirmClear(false)} className="text-ink/60">
                Cancel
              </button>
            </div>
          )}
        </header>
        <div className="border-b border-ink/10 p-3">
          <label className="flex items-center gap-2 rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-[11.5px] text-ink/60 focus-within:border-ink/35">
            <Search size={12} className="shrink-0" />
            <input
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search prompts"
              aria-label="Search prompt history"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-ink outline-none placeholder:text-ink/35"
            />
            <span className="shrink-0 text-[10.5px] text-ink/40">{matches.length}</span>
          </label>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-[11.5px] text-ink/50">
            <Loader2 size={14} className="animate-spin" /> Reading prompt history…
          </div>
        ) : matches.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-[11.5px] text-ink/50">
            <History size={16} className="text-ink/35" />
            <span>{records.length === 0 ? 'No prompts recorded yet.' : 'No prompt matches.'}</span>
          </div>
        ) : (
          <ul className="divide-y divide-ink/10">
            {matches.map((record) => {
              const label = [record.sessionTitle || 'Untitled session', record.workspaceName].filter(Boolean).join(' · ');
              return (
              <li key={record.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap break-words text-[12px] leading-snug text-ink">{record.text}</p>
                  <p className="mt-1 truncate text-[10px] text-ink/50" title={`${label} · ${formatWhen(record.createdAt)}`}>
                    {label} · {formatWhen(record.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="Copy prompt"
                    title="Copy prompt"
                    onClick={() => void copy(record.text)}
                    className="rounded p-1 text-ink/55 hover:bg-ink/5 hover:text-ink"
                  >
                    <Copy size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete prompt"
                    title="Delete prompt"
                    disabled={busyId === record.id}
                    onClick={() => void remove(record)}
                    className="rounded p-1 text-ink/55 hover:bg-error/10 hover:text-error-text disabled:opacity-50"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
