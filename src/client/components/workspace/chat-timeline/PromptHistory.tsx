/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Searchable prompt history (`Ctrl+R` in the composer).
 *
 * `ArrowUp` recall already steps the newest prompts in order; this is the
 * search omp offers on the same chord when the list is long enough that
 * stepping is useless. The list is server-scoped exactly like recall — one
 * chat's prompts, or every session's merged list for a pending chat.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { History, Loader2, Search, X } from 'lucide-preact';
import { searchPromptHistory } from '@/shared/lib/chat/composer/history-search';

interface PromptHistoryProps {
  sessionId: string | null;
  open: boolean;
  onClose: () => void;
  onPick: (text: string) => void;
}

export function PromptHistory({ sessionId, open, onClose, onPick }: PromptHistoryProps) {
  const [prompts, setPrompts] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCursor(0);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const scope = sessionId && !sessionId.startsWith('new-') ? `?sessionId=${encodeURIComponent(sessionId)}` : '';
    fetch(`/api/chat/prompt-history${scope}`)
      .then(async (res) => ({ ok: res.ok, body: (await res.json().catch(() => null)) as { prompts?: unknown } | null }))
      .then(({ ok, body }) => {
        if (cancelled) return;
        if (!ok || !body) {
          setError('Could not read the prompt history.');
          return;
        }
        setPrompts(Array.isArray(body.prompts) ? body.prompts.filter((text): text is string => typeof text === 'string') : []);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not read the prompt history.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, sessionId]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const matches = useMemo(() => searchPromptHistory(prompts, query), [prompts, query]);
  const active = Math.min(cursor, Math.max(0, matches.length - 1));

  useEffect(() => {
    setCursor(0);
  }, [query]);

  if (!open) return null;

  const pick = (text: string | undefined) => {
    if (!text) return;
    onPick(text);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center modal-scrim presence-fade p-4 pt-[12vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Prompt history"
        className="glass-overlay flex max-h-[70vh] w-[min(94vw,640px)] flex-col overflow-hidden rounded-xl border border-ink/20 bg-paper shadow-xl"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setCursor((value) => Math.min(value + 1, matches.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setCursor((value) => Math.max(value - 1, 0));
          } else if (event.key === 'Enter') {
            event.preventDefault();
            pick(matches[active]);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-ink/10 px-3 py-2">
          <History size={14} className="shrink-0 text-ink/60" />
          <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded border border-ink/15 px-2 py-1 text-[11.5px] text-ink/60 focus-within:border-ink/35">
            <Search size={12} className="shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search your prompts"
              aria-label="Search prompt history"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-ink outline-none placeholder:text-ink/35"
            />
          </label>
          <span className="shrink-0 text-[10.5px] text-ink/40">{matches.length}</span>
          <button
            type="button"
            aria-label="Close prompt history"
            onClick={onClose}
            className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink"
          >
            <X size={14} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-overlay-container p-1.5">
          {loading && prompts.length === 0 && (
            <div className="flex items-center justify-center gap-2 py-8 text-[11.5px] text-ink/50">
              <Loader2 size={14} className="animate-spin" /> Reading prompt history…
            </div>
          )}
          {error && (
            <p role="alert" className="m-2 rounded border border-error/30 bg-error/10 px-2 py-1.5 text-[11px] text-error-text">
              {error}
            </p>
          )}
          {!loading && !error && matches.length === 0 && (
            <p className="py-8 text-center text-[11.5px] text-ink/45">
              {prompts.length === 0 ? 'No prompts recorded yet.' : 'No prompt matches.'}
            </p>
          )}
          <ul role="listbox" aria-label="Prompt history results">
            {matches.map((prompt, index) => (
              <li key={`${index}-${prompt.slice(0, 24)}`}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => pick(prompt)}
                  className={`block w-full rounded px-2.5 py-2 text-left text-[12px] leading-snug transition-colors ${
                    index === active ? 'bg-ink/10 text-ink' : 'text-ink/75 hover:bg-ink/5'
                  }`}
                >
                  <span className="line-clamp-2 whitespace-pre-wrap break-words">{prompt}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <p className="border-t border-ink/10 px-3 py-1.5 text-[10.5px] text-ink/40">
          ↑↓ select · Enter use · Esc close
        </p>
      </div>
    </div>,
    document.body,
  );
}