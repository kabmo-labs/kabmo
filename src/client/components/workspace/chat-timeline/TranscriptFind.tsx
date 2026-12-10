/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Find in the transcript (`Alt+/`).
 *
 * The scan runs over the loaded rows and names each match's message, because a
 * highlighted substring inside Markdown would need the renderer's cooperation
 * for every block type. Selecting a match scrolls that row into view and marks
 * it for a moment; the count is honest about the window it searched.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-preact';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

interface TranscriptFindProps {
  open: boolean;
  messages: readonly ChatMessageData[];
  onClose: () => void;
}

interface FindMatch {
  id: string;
  messageId: string;
  kind: string;
  snippet: string;
}

function snippetAround(text: string, needle: string): string {
  const index = text.toLowerCase().indexOf(needle);
  if (index < 0) return text.slice(0, 120);
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + needle.length + 80);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export function buildMatches(messages: readonly ChatMessageData[], query: string): FindMatch[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const matches: FindMatch[] = [];
  for (const message of messages) {
    const fields: { kind: string; text: string }[] = [];
    if (message.content) fields.push({ kind: message.role === 'user' ? 'prompt' : 'answer', text: message.content });
    if (message.notice) fields.push({ kind: 'notice', text: message.notice });
    const thinking = typeof message.thinking === 'string'
      ? message.thinking
      : message.thinking && typeof message.thinking === 'object' ? message.thinking.thought : '';
    if (thinking) fields.push({ kind: 'thinking', text: thinking });
    for (const tool of message.toolCalls ?? []) {
      if (tool.command) fields.push({ kind: `${tool.type} · command`, text: tool.command });
      if (tool.output) fields.push({ kind: `${tool.type} · output`, text: tool.output });
    }
    for (const field of fields) {
      if (!field.text.toLowerCase().includes(needle)) continue;
      matches.push({
        id: `${message.id}-${field.kind}`,
        messageId: message.id,
        kind: field.kind,
        snippet: snippetAround(field.text, needle),
      });
    }
  }
  return matches;
}

function reveal(messageId: string): void {
  const element = document.getElementById(messageId);
  if (!element) return;
  element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const previous = element.style.outline;
  element.style.outline = '2px solid var(--theme-ink)';
  element.style.outlineOffset = '3px';
  setTimeout(() => {
    element.style.outline = previous;
    element.style.outlineOffset = '';
  }, 900);
}

export function TranscriptFind({ open, messages, onClose }: TranscriptFindProps) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCursor(0);
      return;
    }
    inputRef.current?.focus();
  }, [open]);

  const matches = useMemo(() => buildMatches(messages, query), [messages, query]);
  const active = Math.min(cursor, Math.max(0, matches.length - 1));

  useEffect(() => {
    setCursor(0);
  }, [query]);

  if (!open) return null;

  const step = (delta: number) => {
    if (matches.length === 0) return;
    const next = (active + delta + matches.length) % matches.length;
    setCursor(next);
    reveal(matches[next].messageId);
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
        aria-label="Find in transcript"
        className="glass-overlay flex max-h-[70vh] w-[min(94vw,640px)] flex-col overflow-hidden rounded-xl border border-ink/20 bg-paper shadow-xl"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            step(event.shiftKey ? -1 : 1);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-ink/10 px-3 py-2">
          <Search size={14} className="shrink-0 text-ink/60" />
          <input
            ref={inputRef}
            value={query}
            onInput={(event) => setQuery(event.currentTarget.value)}
            placeholder="Find in the loaded transcript"
            aria-label="Find in transcript"
            className="min-w-0 flex-1 bg-transparent text-[12px] text-ink outline-none placeholder:text-ink/35"
          />
          <span className="shrink-0 text-[10.5px] text-ink/45">
            {matches.length === 0 ? '0' : `${active + 1} / ${matches.length}`}
          </span>
          <button
            type="button"
            aria-label="Previous match"
            onClick={() => step(-1)}
            disabled={matches.length === 0}
            className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink disabled:opacity-40"
          >
            <ChevronUp size={14} />
          </button>
          <button
            type="button"
            aria-label="Next match"
            onClick={() => step(1)}
            disabled={matches.length === 0}
            className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink disabled:opacity-40"
          >
            <ChevronDown size={14} />
          </button>
          <button
            type="button"
            aria-label="Close find"
            onClick={onClose}
            className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink"
          >
            <X size={14} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-overlay-container p-1.5">
          {query.trim() === '' && (
            <p className="py-6 text-center text-[11.5px] text-ink/45">Type to find text in the messages on screen.</p>
          )}
          {query.trim() !== '' && matches.length === 0 && (
            <p className="py-6 text-center text-[11.5px] text-ink/45">No match in the loaded transcript.</p>
          )}
          <ul role="listbox" aria-label="Find results">
            {matches.map((match, index) => (
              <li key={match.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => { setCursor(index); reveal(match.messageId); }}
                  className={`flex w-full items-start gap-2 rounded px-2.5 py-2 text-left transition-colors ${
                    index === active ? 'bg-ink/10' : 'hover:bg-ink/5'
                  }`}
                >
                  <span className="mt-0.5 shrink-0 rounded bg-ink/10 px-1 text-[9.5px] font-mono uppercase tracking-wide text-ink/60">
                    {match.kind}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[11.5px] leading-snug text-ink/75">
                    {match.snippet}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>,
    document.body,
  );
}