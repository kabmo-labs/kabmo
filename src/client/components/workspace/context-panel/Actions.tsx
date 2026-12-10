/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The context panel's action menu: compact, clear, handoff.
 *
 * These are session-level operations with no natural place in the telemetry
 * body, so they hang off the header like every other panel's overflow. Each one
 * waits for the child's answer and reports its refusal — a failed compaction
 * that merely closed the dialog would read as success.
 */

import { useRef, useState } from 'preact/hooks';
import { MoreHorizontal } from 'lucide-preact';
import type { AnchorRect } from '@/shared/lib/ui/menu-anchor';
import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { Modal } from '@/client/components/common/Modal';
import {
  clearSessionContext,
  compactSessionContext,
  handoffSessionContext,
  type ContextActionResult,
} from '@/client/hooks/chat/timeline/context-actions';

interface ContextActionsProps {
  sessionId: string | null;
  onChanged: () => void;
  onNotice: (message: string, tone: 'success' | 'error' | 'warning') => void;
}

type Dialog = 'compact' | 'clear' | 'handoff';

const TITLES: Record<Dialog, string> = {
  compact: 'Compact context',
  clear: 'Clear context',
  handoff: 'Hand off context',
};

const BODIES: Record<Dialog, string> = {
  compact: 'Replace older turns with a model-written summary. The timeline keeps every message; the next request sees the compacted context.',
  clear: 'Start the model conversation again from the system prompt. The session, its title and its file stay; the timeline collapses to the reset boundary.',
  handoff: 'Write a handoff summary and continue from it as the compaction summary. Useful when another session must pick the work up.',
};

export function ContextActions({ sessionId, onChanged, onNotice }: ContextActionsProps) {
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const open = (next: Dialog) => {
    setAnchor(null);
    setError(null);
    setInstructions('');
    setDialog(next);
  };

  const run = async () => {
    if (!sessionId || !dialog || busy) return;
    setBusy(true);
    setError(null);
    const result: ContextActionResult = dialog === 'compact'
      ? await compactSessionContext(sessionId, instructions)
      : dialog === 'clear'
        ? await clearSessionContext(sessionId)
        : await handoffSessionContext(sessionId, instructions);
    setBusy(false);
    if (!result.ok) {
      setError(result.error ?? 'The agent refused the operation');
      return;
    }
    setDialog(null);
    onChanged();
    onNotice(
      dialog === 'compact' ? 'Context compacted' : dialog === 'clear' ? 'Context cleared' : 'Handoff written',
      'success',
    );
  };

  if (!sessionId || sessionId.startsWith('new-')) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="Context actions"
        title="Context actions"
        onClick={() => setAnchor(triggerRef.current?.getBoundingClientRect() ?? null)}
        className="flex-shrink-0 rounded-md p-1.5 text-ink/80 transition-colors hover:bg-ink/5 hover:text-ink"
      >
        <MoreHorizontal size={14} />
      </button>
      <AnchoredMenu
        anchor={anchor}
        role="menu"
        ariaLabel="Context actions"
        className="w-52 bg-paper border border-ink/15 rounded-lg shadow-xl py-1 text-xs text-ink font-sans"
        onClose={() => setAnchor(null)}
      >
        <MenuRow label="Compact…" onClick={() => open('compact')} />
        <MenuRow label="Clear context…" onClick={() => open('clear')} />
        <MenuRow label="Handoff…" onClick={() => open('handoff')} />
      </AnchoredMenu>

      {dialog && (
        <Modal
          onClose={() => (busy ? undefined : setDialog(null))}
          header={<span className="text-[13px] font-semibold text-ink">{TITLES[dialog]}</span>}
          ariaLabel={TITLES[dialog]}
        >
          <p className="text-[11.5px] leading-relaxed text-ink/65">{BODIES[dialog]}</p>
          {dialog !== 'clear' && (
            <textarea
              value={instructions}
              onInput={(event) => setInstructions(event.currentTarget.value)}
              rows={3}
              placeholder={dialog === 'compact' ? 'Optional focus for the summary' : 'Optional instructions for the handoff'}
              aria-label="Instructions"
              className="mt-3 w-full resize-y rounded border border-ink/20 bg-canvas px-2 py-1.5 text-[12px] text-ink outline-none focus:border-ink/40"
            />
          )}
          {error && (
            <p role="alert" className="mt-2 rounded border border-error/30 bg-error/10 px-2 py-1.5 text-[11px] text-error-text">
              {error}
            </p>
          )}
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setDialog(null)}
              className="rounded border border-ink/20 px-3 py-1.5 text-[11.5px] text-ink/70 hover:bg-ink/5 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run()}
              className="rounded border border-ink/25 bg-ink/10 px-3 py-1.5 text-[11.5px] text-ink hover:bg-ink/15 disabled:opacity-50"
            >
              {busy ? 'Working…' : dialog === 'compact' ? 'Compact' : dialog === 'clear' ? 'Clear context' : 'Write handoff'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function MenuRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="block w-full px-3 py-1.5 text-left text-[11.5px] text-ink/80 transition-colors hover:bg-ink/5 hover:text-ink"
    >
      {label}
    </button>
  );
}