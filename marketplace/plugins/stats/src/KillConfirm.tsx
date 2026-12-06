/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The confirmation a kill gets — the only destructive control in this panel.
 *
 * A process row is 22px tall and the table is dense, so a bare `×` beside it is
 * one mis-click from killing the run the user is reading. This dialog is what
 * stands between them, and it names the process, its pid and what it is holding
 * so the reader can tell whether it is the one they meant.
 *
 * Three behaviours, each a correctness rule rather than polish:
 *
 * - **Cancel is focused first.** Enter on an accidental open must not kill. The
 *   host's dialog shell owns Escape and the Tab trap; this file only chooses
 *   which control gets the initial focus.
 * - **The panel's own refusal is shown here, inline.** The server answers
 *   `{ killed: false, reason }` for a pid it will not signal (a stale row, a
 *   foreign process); closing the dialog and dropping the sentence would leave
 *   the user pressing a button that does nothing.
 */

import { useEffect, useRef } from 'preact/hooks';
import { Button, Dialog } from '@kabmo-labs/kabmo-ui/components';

import { formatBytes } from './format';
import type { ProcessRow } from './snapshot';

export interface KillConfirmProps {
  row: ProcessRow;
  /** The kill call is in flight. */
  pending: boolean;
  /** The server's refusal for this attempt, or a transport error. */
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function KillConfirm({ row, pending, error, onCancel, onConfirm }: KillConfirmProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  const footer = (
    <div class="flex items-center justify-end gap-2 px-4 py-3 border-t border-ink/10">
      <Button ref={cancelRef} onClick={onCancel}>
        Cancel
      </Button>
      <Button variant="danger" onClick={onConfirm} disabled={pending}>
        {pending ? 'Stopping…' : 'Stop process'}
      </Button>
    </div>
  );

  return (
    <Dialog
      title={`Stop pid ${row.pid}?`}
      onClose={onCancel}
      maxWidthClass="max-w-sm"
      footer={footer}
    >
      <div class="flex flex-col gap-3 p-4">
        <p class="font-sans text-xs text-ink/70">
          {row.title}
          {row.detail ? <span class="block font-mono text-[10px] text-ink/45">{row.detail}</span> : null}
        </p>

        <dl class="grid grid-cols-2 gap-1 font-mono text-[10px] text-ink/50">
          <dt>memory</dt>
          <dd class="text-right text-ink/70">
            {formatBytes(row.memory)}
            {row.memorySource === 'footprint' ? ' footprint' : ' rss'}
          </dd>
          <dt>threads</dt>
          <dd class="text-right text-ink/70">{row.threads > 0 ? row.threads : '—'}</dd>
        </dl>

        <p class="font-sans text-[11px] text-ink/60">
          Sends <span class="font-mono">SIGTERM</span>: the process flushes and exits. Work it was running is lost.
          A process that ignores the signal stays in the table — press again to re-send.
        </p>

        {error ? (
          <p role="alert" class="rounded border border-error/30 bg-error/10 px-2 py-1 font-sans text-[11px] text-error">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
