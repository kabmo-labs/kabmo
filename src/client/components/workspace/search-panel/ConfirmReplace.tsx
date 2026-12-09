/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The confirmation before a search replace writes to disk.
 *
 * Both replace entries (the Replace All button and the per-file button on a
 * result header) rewrite files in place, with no undo in the panel. The dialog
 * therefore names the scope it is about to touch and the exact pair it swaps,
 * so a typo in the replace field is caught before the write instead of after.
 *
 * It portals to `<body>`: the panel is mounted inside the workspace dock, whose
 * scroll containers and transforms would otherwise size or clip a `fixed`
 * scrim.
 */

import { useMemo } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { AlertTriangle, ReplaceAll } from 'lucide-preact';
import { Modal } from '@/client/components/common/Modal';
import type { SearchResultItem } from '@kabmo-labs/kabmo-app-contracts/fs';

/** The pending scope: `file` undefined means every file with a result. */
export interface ReplaceRequest {
  file?: string;
}

export interface ConfirmReplaceProps {
  /** The request awaiting confirmation, or null while the dialog is closed. */
  request: ReplaceRequest | null;
  query: string;
  replacement: string;
  results: readonly SearchResultItem[];
  /** The list stopped at its cap, so files past the cap are not part of the write. */
  truncated: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Matches and files the write covers.
 *
 * `ranges` is what the server reported per line, so a line with two hits counts
 * twice. A result without ranges still counts once, because rg already matched
 * that line at least once.
 */
function scopeOf(
  request: ReplaceRequest,
  results: readonly SearchResultItem[],
  truncated: boolean,
): { matches: string; where: string } {
  const targets = request.file ? results.filter((r) => r.file === request.file) : results;
  const files = request.file ? 1 : new Set(results.map((r) => r.file)).size;
  const matches = targets.reduce((total, r) => total + Math.max(r.ranges?.length ?? 0, 1), 0);
  const count = `${truncated ? 'at least ' : ''}${matches.toLocaleString()}`;
  return {
    matches: `${count} ${matches === 1 ? 'match' : 'matches'}`,
    where: files === 1 ? '1 file' : `${files} files`,
  };
}

export function ConfirmReplace({
  request,
  query,
  replacement,
  results,
  truncated,
  onCancel,
  onConfirm,
}: ConfirmReplaceProps) {
  const scope = useMemo(
    () => (request ? scopeOf(request, results, truncated) : null),
    [request, results, truncated],
  );

  if (!request || !scope) return null;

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
              {request.file ? 'Replace in this file?' : `Replace ${scope.matches}?`}
            </h2>
            <p className="text-[11px] text-ink/50 truncate">{request.file ?? scope.where}</p>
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
            <span>{request.file ? 'Replace in file' : 'Replace all'}</span>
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

        <div className="flex items-start gap-2 px-3 py-2 rounded-md border border-error/30 bg-error/5 text-[11px] text-ink/75">
          <AlertTriangle size={13} className="mt-0.5 shrink-0 text-error-text" />
          <span>
            Every match in the listed files is rewritten on disk, including lines this result list did
            not show. The panel cannot undo that write.
          </span>
        </div>

        {truncated && (
          <p className="text-[11px] leading-relaxed text-ink/60">
            The result list stopped at its limit, so files it did not reach are left untouched.
          </p>
        )}
      </div>
    </Modal>,
    document.body,
  );
}
