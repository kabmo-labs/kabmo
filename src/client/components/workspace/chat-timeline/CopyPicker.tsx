/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `/copy` — pick a message or a block from the conversation to copy.
 *
 * The per-message Copy buttons already cover "copy this answer"; this is the
 * picker omp opens for "copy that one line the tool printed five turns ago".
 * Rows are built newest-first from the loaded transcript: a user/assistant
 * body, a thinking block, or a tool call's command/output pair.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Check, Copy, Search, X } from 'lucide-preact';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { copyToClipboard } from '@/client/hooks/ui/clipboard';
import { useToasts } from '@/client/hooks/ui/toasts';

interface CopyPickerProps {
  open: boolean;
  messages: readonly ChatMessageData[];
  onClose: () => void;
}

export interface CopyItem {
  id: string;
  kind: string;
  text: string;
}

export function buildCopyItems(messages: readonly ChatMessageData[]): CopyItem[] {
  const items: CopyItem[] = [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.content.trim()) {
      items.push({
        id: `${message.id}-content`,
        kind: message.role === 'user' ? 'prompt' : 'answer',
        text: message.content,
      });
    }
    const thinking = typeof message.thinking === 'string'
      ? message.thinking
      : message.thinking && typeof message.thinking === 'object'
        ? message.thinking.thought
        : undefined;
    if (thinking?.trim()) {
      items.push({ id: `${message.id}-thinking`, kind: 'thinking', text: thinking });
    }
    for (const tool of message.toolCalls ?? []) {
      const label = tool.type === 'bash' ? 'bash' : tool.type;
      if (tool.command?.trim()) {
        items.push({ id: `${tool.id}-command`, kind: `${label} · command`, text: tool.command });
      }
      if (tool.output?.trim()) {
        items.push({ id: `${tool.id}-output`, kind: `${label} · output`, text: tool.output });
      }
    }
  }
  return items;
}

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > 220 ? `${flat.slice(0, 219)}…` : flat;
}

export function CopyPicker({ open, messages, onClose }: CopyPickerProps) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { pushToast } = useToasts();

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(0);
      setCopied(null);
      inputRef.current?.focus();
    }
  }, [open]);

  const items = useMemo(() => buildCopyItems(messages), [messages]);
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items.slice(0, 200);
    return items
      .filter((item) => `${item.kind} ${item.text}`.toLowerCase().includes(needle))
      .slice(0, 200);
  }, [items, query]);
  const active = Math.min(cursor, Math.max(0, matches.length - 1));

  if (!open) return null;

  const copy = async (item: CopyItem | undefined) => {
    if (!item) return;
    const ok = await copyToClipboard(item.text);
    if (!ok) {
      pushToast('Could not copy to the clipboard', 'error');
      return;
    }
    setCopied(item.id);
    pushToast(`Copied ${item.kind}`, 'success');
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
        aria-label="Copy from conversation"
        className="glass-overlay flex max-h-[70vh] w-[min(94vw,680px)] flex-col overflow-hidden rounded-xl border border-ink/20 bg-paper shadow-xl"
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
            void copy(matches[active]);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
        }}
      >
        <div className="flex items-center gap-2 border-b border-ink/10 px-3 py-2">
          <Copy size={14} className="shrink-0 text-ink/60" />
          <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded border border-ink/15 px-2 py-1 text-[11.5px] text-ink/60 focus-within:border-ink/35">
            <Search size={12} className="shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onInput={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search messages and blocks"
              aria-label="Search conversation"
              className="min-w-0 flex-1 bg-transparent text-[12px] text-ink outline-none placeholder:text-ink/35"
            />
          </label>
          <span className="shrink-0 text-[10.5px] text-ink/40">{matches.length}</span>
          <button
            type="button"
            aria-label="Close copy picker"
            onClick={onClose}
            className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink"
          >
            <X size={14} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-overlay-container p-1.5">
          {matches.length === 0 && (
            <p className="py-8 text-center text-[11.5px] text-ink/45">
              {items.length === 0 ? 'Nothing in this conversation to copy.' : 'No block matches.'}
            </p>
          )}
          <ul role="listbox" aria-label="Copy targets">
            {matches.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => void copy(item)}
                  className={`flex w-full items-start gap-2 rounded px-2.5 py-2 text-left transition-colors ${
                    index === active ? 'bg-ink/10' : 'hover:bg-ink/5'
                  }`}
                >
                  <span className="mt-0.5 shrink-0 rounded bg-ink/10 px-1 text-[9.5px] font-mono uppercase tracking-wide text-ink/60">
                    {item.kind}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[11.5px] leading-snug text-ink/75">
                    {preview(item.text)}
                  </span>
                  {copied === item.id
                    ? <Check size={12} className="mt-0.5 shrink-0 text-ink/60" />
                    : <Copy size={12} className="mt-0.5 shrink-0 text-ink/30" />}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <p className="border-t border-ink/10 px-3 py-1.5 text-[10.5px] text-ink/40">
          ↑↓ select · Enter copy · Esc close
        </p>
      </div>
    </div>,
    document.body,
  );
}