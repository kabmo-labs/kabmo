/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The session-tree navigator: omp's `/tree`, as a web overlay.
 *
 * A picker, not a transcript: rows are flattened and bounded by
 * `session-tree/view`, and selecting one MOVES THE LEAF. The branch that is
 * left stays in the file (that is what makes this different from the
 * destructive per-turn Undo), so the old path remains reachable here.
 *
 * A user row rewinds PAST itself and puts the prompt back in the composer;
 * every other row lands on it. That decision is omp's (`navigateTree`), and the
 * server returns the draft it produced, so the client never re-derives it.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { GitBranch, Loader2, RefreshCw, Search, Tag, X } from 'lucide-preact';
import type { SessionTreeRow } from '@kabmo-labs/kabmo-omp/session-tree/view';
import { LabelEditor } from '@/client/components/workspace/session-tree/LabelEditor';
import { CHECKBOX_CLASS } from '@/client/components/common/checkbox/style';
import {
  navigateSessionTree,
  setSessionTreeLabel,
  useSessionTree,
} from '@/client/hooks/chat/timeline/session-tree';

interface SessionTreePanelProps {
  sessionId: string | null;
  open: boolean;
  onClose: () => void;
  /** Apply the moved leaf: reload that branch and restore any draft omp
   *  produced for a user row. */
  onMoved: (leafId: string | null, editorText?: string) => void;
}

type Filter = 'conversation' | 'all' | 'user' | 'labeled';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'conversation', label: 'Conversation' },
  { id: 'user', label: 'User' },
  { id: 'labeled', label: 'Labeled' },
  { id: 'all', label: 'All' },
];

const MAX_VISIBLE_ROWS = 1_500;

function matchesFilter(row: SessionTreeRow, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (filter === 'user') return row.role === 'user';
  if (filter === 'labeled') return Boolean(row.label);
  return row.kind !== 'meta';
}

function rowTitle(row: SessionTreeRow): string {
  const text = row.text.trim();
  if (text) return text;
  if (row.role) return `(${row.role})`;
  return `(${row.type})`;
}

export function SessionTreePanel({ sessionId, open, onClose, onMoved }: SessionTreePanelProps) {
  const tree = useSessionTree(sessionId, open);
  const [filter, setFilter] = useState<Filter>('conversation');
  const [query, setQuery] = useState('');
  const [summarize, setSummarize] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [labelTarget, setLabelTarget] = useState<SessionTreeRow | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [labelSaving, setLabelSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActionError(null);
      setBusyId(null);
      setLabelTarget(null);
    }
  }, [open]);

  useEffect(() => {
    const win = globalThis.window;
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || labelTarget) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => win.removeEventListener('keydown', onKey);
  }, [open, onClose, labelTarget]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tree.rows.filter((row) => {
      if (!matchesFilter(row, filter)) return false;
      if (!needle) return true;
      return `${row.text} ${row.label ?? ''} ${row.id}`.toLowerCase().includes(needle);
    });
  }, [tree.rows, filter, query]);

  const visible = filtered.slice(0, MAX_VISIBLE_ROWS);

  const move = async (row: SessionTreeRow) => {
    if (!sessionId || busyId) return;
    if (row.id === tree.leafId && row.role !== 'user') {
      setActionError('Already at this point.');
      return;
    }
    setBusyId(row.id);
    setActionError(null);
    const result = await navigateSessionTree(sessionId, row.id, {
      summarize,
      customInstructions: instructions,
    });
    setBusyId(null);
    if (!result.ok) {
      setActionError(result.cancelled ? 'Navigation cancelled.' : result.error ?? 'Could not move the session tree.');
      return;
    }
    onMoved(result.leafId ?? null, result.editorText);
    onClose();
  };

  const saveLabel = async () => {
    if (!sessionId || !labelTarget || labelSaving) return;
    setLabelSaving(true);
    const result = await setSessionTreeLabel(sessionId, labelTarget.id, labelDraft);
    setLabelSaving(false);
    if (!result.ok) {
      setActionError(result.error ?? 'Could not set the label');
      return;
    }
    setLabelTarget(null);
    tree.reload();
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center modal-scrim presence-fade p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Session tree"
        className="glass-overlay flex h-[min(82vh,720px)] w-[min(94vw,780px)] flex-col overflow-hidden rounded-xl border border-ink/20 bg-paper shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-ink/10 px-4 py-2.5">
          <GitBranch size={15} className="shrink-0 text-ink/70" />
          <h2 className="text-[13px] font-semibold text-ink">Session tree</h2>
          {tree.live && (
            <span className="rounded bg-ink/10 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide text-ink/60">
              live
            </span>
          )}
          <span className="ml-auto text-[11px] text-ink/45">
            {filtered.length} entr{filtered.length === 1 ? 'y' : 'ies'}
          </span>
          <button
            type="button"
            aria-label="Refresh session tree"
            title="Refresh"
            onClick={tree.reload}
            className="rounded-md p-1.5 text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <RefreshCw size={14} className={tree.loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            aria-label="Close session tree"
            title="Close"
            onClick={onClose}
            className="rounded-md p-1.5 text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-ink/10 px-3 py-2">
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={filter === entry.id}
              onClick={() => setFilter(entry.id)}
              className={`rounded border px-2 py-1 text-[11px] transition-colors ${
                filter === entry.id
                  ? 'border-ink/30 bg-ink/10 text-ink'
                  : 'border-ink/10 text-ink/60 hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {entry.label}
            </button>
          ))}
          <label className="ml-auto flex min-w-[160px] flex-1 items-center gap-1.5 rounded border border-ink/15 px-2 py-1 text-[11px] text-ink/60 focus-within:border-ink/35">
            <Search size={12} className="shrink-0" />
            <input
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search entries"
              aria-label="Search session tree"
              className="min-w-0 flex-1 bg-transparent text-[11.5px] text-ink outline-none placeholder:text-ink/35"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-overlay-container px-2 py-2">
          {tree.loading && tree.rows.length === 0 && (
            <div className="flex h-full items-center justify-center gap-2 text-[12px] text-ink/50">
              <Loader2 size={14} className="animate-spin" /> Reading the session tree…
            </div>
          )}
          {tree.error && (
            <div role="alert" className="m-2 rounded border border-error/30 bg-error/10 px-3 py-2 text-[11.5px] text-error-text">
              {tree.error}
            </div>
          )}
          {actionError && (
            <div role="alert" className="m-2 rounded border border-error/30 bg-error/10 px-3 py-2 text-[11.5px] text-error-text">
              {actionError}
            </div>
          )}
          {!tree.loading && !tree.error && visible.length === 0 && (
            <div className="flex h-full items-center justify-center text-[12px] text-ink/45">No entries match.</div>
          )}
          <ul role="list" className="space-y-px">
            {visible.map((row) => (
              <li key={row.id}>
                <div
                  className={`group flex items-start gap-2 rounded px-2 py-1.5 transition-colors ${
                    row.id === tree.leafId ? 'bg-ink/10' : 'hover:bg-ink/5'
                  }`}
                  style={{ paddingLeft: `${8 + Math.min(row.depth, 12) * 14}px` }}
                >
                  <button
                    type="button"
                    disabled={Boolean(busyId)}
                    onClick={() => void move(row)}
                    className="flex min-w-0 flex-1 items-start gap-2 text-left disabled:opacity-50"
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-3 shrink-0 text-center font-mono text-[11px] ${
                        row.id === tree.leafId ? 'text-ink' : row.onPath ? 'text-ink/50' : 'text-transparent'
                      }`}
                    >
                      {busyId === row.id ? '…' : '•'}
                    </span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-ink/10 px-1 text-[9.5px] font-mono uppercase tracking-wide text-ink/60">
                          {row.role ?? row.type}
                        </span>
                        {row.label && (
                          <span className="rounded border border-ink/15 px-1 text-[10px] text-ink/70">{row.label}</span>
                        )}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] leading-snug text-ink/80">
                        {rowTitle(row)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Label ${rowTitle(row)}`}
                    title="Set label"
                    onClick={() => {
                      setLabelTarget(row);
                      setLabelDraft(row.label ?? '');
                    }}
                    className="touch-visible mt-0.5 rounded p-1 text-ink/35 opacity-0 transition-colors hover:bg-ink/10 hover:text-ink group-hover:opacity-100"
                  >
                    <Tag size={12} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {filtered.length > visible.length && (
            <p className="px-2 py-2 text-[11px] text-ink/45">
              Showing {visible.length} of {filtered.length} entries. Narrow the search to see the rest.
            </p>
          )}
        </div>

        <div className="border-t border-ink/10 px-3 py-2">
          <label className="flex items-center gap-2 text-[11.5px] text-ink/70">
            <input
              type="checkbox"
              className={CHECKBOX_CLASS}
              checked={summarize}
              onChange={(event) => setSummarize(event.currentTarget.checked)}
            />
            Summarize the branch being left
          </label>
          {summarize && (
            <input
              value={instructions}
              onInput={(event) => setInstructions(event.currentTarget.value)}
              placeholder="Optional instructions for the summary"
              aria-label="Branch summary instructions"
              className="mt-1.5 w-full rounded border border-ink/15 bg-canvas px-2 py-1 text-[11.5px] text-ink outline-none focus:border-ink/35"
            />
          )}
          <p className="mt-1 text-[10.5px] text-ink/40">
            A prompt moves the leaf to just before itself and returns its text to the composer.
          </p>
        </div>
      </div>

      {labelTarget && (
        <LabelEditor
          title={rowTitle(labelTarget)}
          value={labelDraft}
          saving={labelSaving}
          onInput={setLabelDraft}
          onCancel={() => setLabelTarget(null)}
          onSave={() => void saveLabel()}
        />
      )}
    </div>,
    document.body,
  );
}