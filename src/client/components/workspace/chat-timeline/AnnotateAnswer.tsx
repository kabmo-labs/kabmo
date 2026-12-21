/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `/annotate` — attach notes to the last reply and paste them as feedback.
 *
 * omp's annotate overlay accepts diffs, files and session messages; this is the
 * source the web console can quote without a second view: the latest answer,
 * split into its blank-line blocks. Selecting blocks and writing a note
 * composes a quoted prompt the operator can edit before sending — the notes
 * are pasted, never submitted on their own.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Highlighter, X } from 'lucide-preact';
import { CHECKBOX_CLASS } from '@/client/components/common/checkbox/style';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

interface AnnotateAnswerProps {
  open: boolean;
  messages: readonly ChatMessageData[];
  onClose: () => void;
  onCompose: (text: string) => void;
}

export function lastAnswerBlocks(messages: readonly ChatMessageData[]): string[] {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === 'user' || message.notice || !message.content.trim()) continue;
    const blocks = message.content.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
    if (blocks.length > 0) return blocks.slice(0, 60);
  }
  return [];
}

export function AnnotateAnswer({ open, messages, onClose, onCompose }: AnnotateAnswerProps) {
  const blocks = useMemo(() => lastAnswerBlocks(messages), [messages]);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [command, setCommand] = useState('');

  useEffect(() => {
    setSelected(blocks.map(() => false));
    setNotes(blocks.map(() => ''));
    setCommand('');
  }, [blocks.length, open]);

  useEffect(() => {
    const win = globalThis.window;
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => win.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const compose = () => {
    const parts: string[] = [];
    blocks.forEach((block, index) => {
      if (!selected[index]) return;
      const note = notes[index]?.trim();
      parts.push(`> ${block.replace(/\n/g, '\n> ')}`);
      if (note) parts.push(`Note: ${note}`);
      parts.push('');
    });
    if (parts.length === 0) return;
    parts.push('Apply this feedback to your last reply. Do not reprint the whole answer.');
    if (command.trim()) parts.push('', command.trim());
    onCompose(parts.join('\n').trim());
    onClose();
  };

  const chosen = selected.filter(Boolean).length;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center modal-scrim presence-fade p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Annotate the last reply"
        className="glass-overlay flex h-[min(84vh,760px)] w-[min(94vw,760px)] flex-col overflow-hidden rounded-xl border border-ink/20 bg-paper shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-ink/10 px-4 py-2.5">
          <Highlighter size={15} className="shrink-0 text-ink/70" />
          <h2 className="text-[13px] font-semibold text-ink">Annotate the last reply</h2>
          <span className="ml-auto text-[10.5px] text-ink/45">{chosen} block{chosen === 1 ? '' : 's'} selected</span>
          <button
            type="button"
            aria-label="Close annotate"
            onClick={onClose}
            className="rounded p-1 text-ink/60 hover:bg-ink/5 hover:text-ink"
          >
            <X size={15} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-overlay-container p-3">
          {blocks.length === 0 ? (
            <p className="py-10 text-center text-[12px] text-ink/45">There is no reply to annotate yet.</p>
          ) : (
            <ul className="space-y-2">
              {blocks.map((block, index) => (
                <li key={`${index}-${block.slice(0, 16)}`} className="rounded-lg border border-ink/10">
                  <label className="flex cursor-pointer items-start gap-2 px-2.5 py-2">
                    <input
                      type="checkbox"
                      className={`${CHECKBOX_CLASS} mt-0.5 shrink-0`}
                      checked={selected[index] ?? false}
                      onChange={(event) => {
                        const next = [...selected];
                        next[index] = event.currentTarget.checked;
                        setSelected(next);
                      }}
                    />
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-ink/70">
                      {block}
                    </span>
                  </label>
                  {selected[index] && (
                    <div className="border-t border-ink/5 px-2.5 py-1.5">
                      <input
                        value={notes[index] ?? ''}
                        onInput={(event) => {
                          const next = [...notes];
                          next[index] = event.currentTarget.value;
                          setNotes(next);
                        }}
                        placeholder="What should change here?"
                        aria-label={`Note for block ${index + 1}`}
                        className="w-full rounded border border-ink/15 bg-canvas px-2 py-1 text-[11.5px] text-ink outline-none focus:border-ink/35"
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2 border-t border-ink/10 px-3 py-2">
          <input
            value={command}
            onInput={(event) => setCommand(event.currentTarget.value)}
            placeholder="Optional instruction for the whole revision"
            aria-label="Revision instruction"
            className="w-full rounded border border-ink/15 bg-canvas px-2 py-1.5 text-[11.5px] text-ink outline-none focus:border-ink/35"
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10.5px] text-ink/40">Notes are pasted into the composer; nothing is sent yet.</p>
            <button
              type="button"
              disabled={chosen === 0}
              onClick={compose}
              className="rounded border border-ink/25 bg-ink/10 px-3 py-1.5 text-[11.5px] text-ink hover:bg-ink/15 disabled:opacity-50"
            >
              Paste into prompt
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}