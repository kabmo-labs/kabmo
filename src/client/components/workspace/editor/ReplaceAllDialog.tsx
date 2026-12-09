/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The confirmation before the editor's Replace all rewrites the buffer.
 *
 * Replace one is a single undoable edit the user is already looking at; Replace
 * all can touch every line of a large file, so it goes through a dialog that
 * names the scope and the find/replace pair. The dialog portals to `<body>`
 * because the find bar is `absolute` inside the editor panel, a subtree whose
 * scroll containers would clip a `fixed` scrim.
 *
 * Two facts the dialog states because the count alone understates them:
 * a capped match list does not mean a capped write, and the "in selection"
 * toggle restricts the LIST, not the replace.
 */

import { createPortal } from 'preact/compat';
import { AlertTriangle, ReplaceAll } from 'lucide-preact';
import { Modal } from '@/client/components/common/Modal';

export interface ReplaceAllDialogProps {
  open: boolean;
  /** Matches in the widget's list; capped and selection-restricted. */
  matches: number;
  truncated: boolean;
  query: string;
  replacement: string;
  isRegex: boolean;
  inSelection: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ReplaceAllDialog({
  open,
  matches,
  truncated,
  query,
  replacement,
  isRegex,
  inSelection,
  onCancel,
  onConfirm,
}: ReplaceAllDialogProps) {
  if (!open) return null;

  // A cap or a selection makes the list a lower bound on what the write touches,
  // so the title stops promising a count it cannot keep.
  const exact = !truncated && !inSelection;
  const count = `${matches.toLocaleString()}${truncated ? '+' : ''}`;

  return createPortal(
    <Modal
      onClose={onCancel}
      zClass="z-[80]"
      maxWidthClass="max-w-[460px]"
      header={
        <div className="flex items-center gap-3 min-w-0">
          <ReplaceAll size={16} className="text-ink/60 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">
              {exact ? `Replace ${matches === 1 ? '1 match' : `${count} matches`}?` : 'Replace all matches?'}
            </h2>
            <p className="text-[11px] text-ink/50 truncate">
              {exact ? 'In this file' : `${count} in this list`}
            </p>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-ink/10">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-1.5 rounded-md border border-ink/20 text-xs font-medium text-ink hover:bg-ink/5 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3.5 py-1.5 rounded-md bg-ink text-canvas text-xs font-medium hover:bg-ink/90 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <ReplaceAll size={13} />
            <span>Replace all</span>
          </button>
        </div>
      }
    >
      <div className="px-5 py-4 space-y-3">
        <div className="rounded-md border border-ink/15 divide-y divide-ink/10 text-[11px]">
          <div className="flex gap-3 px-3 py-2">
            <span className="w-24 shrink-0 text-ink/50">Find</span>
            <code className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-ink">{query}</code>
          </div>
          <div className="flex gap-3 px-3 py-2">
            <span className="w-24 shrink-0 text-ink/50">Replace with</span>
            <code className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-ink">
              {replacement || <span className="font-sans italic text-ink/40">nothing, the match is removed</span>}
            </code>
          </div>
        </div>

        {isRegex && (
          <p className="text-[11px] leading-relaxed text-ink/60">
            Group references such as $1 expand against each match.
          </p>
        )}

        <div className="flex items-start gap-2 px-3 py-2 rounded-md border border-error/30 bg-error/5 text-[11px] text-ink/75">
          <AlertTriangle size={13} className="mt-0.5 shrink-0 text-error-text" />
          <span>
            Rewrites the editor buffer as one undoable edit. Saving the file is still a separate step.
          </span>
        </div>

        {inSelection && (
          <p className="text-[11px] leading-relaxed text-ink/60">
            The selection toggle limited the match list. Replace all rewrites every match in the buffer.
          </p>
        )}

        {truncated && (
          <p className="text-[11px] leading-relaxed text-ink/60">
            The match list stopped at its limit. Replace all still rewrites every match in the buffer.
          </p>
        )}
      </div>
    </Modal>,
    document.body,
  );
}
