/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The confirmation dialog for restoring files from the session change journal.
 *
 * Opens from the run's changed-files summary (a file row or the whole run) and
 * from the journal diff panel. The server dry-run runs on open; the dialog
 * lists every write, delete, folder, conflict and skip, asks for an explicit
 * choice on each conflict, and only then sends apply with the preview digest.
 * Restore writes the working tree — it does not rewind the chat.
 */

import { useMemo } from 'preact/hooks';
import { AlertTriangle, Loader2, RotateCcw } from 'lucide-preact';
import { Modal } from '@/client/components/common/Modal';
import { PlanList } from '@/client/components/workspace/restore-dialog/PlanList';
import { useRestoreChanges } from '@/client/hooks/workspace/restore-changes';
import type { RestoreDirection, RestoreScope } from '@/shared/lib/changes/restore-types';

export interface RestoreDialogProps {
  sessionId: string;
  scope: RestoreScope;
  direction?: RestoreDirection;
  title?: string;
  /** What the scope names (a path or a run), shown under the title. */
  subtitle?: string;
  onClose: () => void;
  onApplied?: () => void;
}

const BLOCKING_SKIP_REASONS: Readonly<Record<string, true>> = {
  'outside-root': true,
  'invalid-path': true,
  symlink: true,
  'is-directory': true,
  'parent-not-directory': true,
  'missing-blob': true,
  'backup-unavailable': true,
  'backup-exists': true,
};

export function RestoreDialog({
  sessionId,
  scope,
  direction = 'before',
  title,
  subtitle,
  onClose,
  onApplied,
}: RestoreDialogProps) {
  const {
    loading,
    applying,
    error,
    plan,
    planDigest,
    choices,
    setChoice,
    acknowledgeGaps,
    setAcknowledgeGaps,
    apply,
  } = useRestoreChanges(sessionId, scope, direction);

  const actions = plan?.actions ?? [];
  const conflicts = actions.filter((action) => action.kind === 'conflict');
  const pendingConflicts = conflicts.filter((action) => !choices[action.path]);
  const blockedSkips = actions.filter(
    (action) => action.kind === 'skip' && action.reason !== undefined && BLOCKING_SKIP_REASONS[action.reason] === true,
  );
  const gaps = plan?.gaps ?? [];
  const needsGapAck = gaps.length > 0 && !acknowledgeGaps;
  const applicable = actions.some(
    (action) => action.kind === 'write' || action.kind === 'delete' || action.kind === 'mkdir',
  );
  const canApply = useMemo(
    () => !loading && !applying && Boolean(planDigest) && applicable
      && pendingConflicts.length === 0 && blockedSkips.length === 0 && !needsGapAck,
    [loading, applying, planDigest, applicable, pendingConflicts.length, blockedSkips.length, needsGapAck],
  );

  let hint: string | null = null;
  if (!loading && plan) {
    if (pendingConflicts.length > 0) {
      hint = `${pendingConflicts.length} conflict${pendingConflicts.length === 1 ? '' : 's'} need${pendingConflicts.length === 1 ? 's' : ''} a choice before restoring.`;
    } else if (blockedSkips.length > 0) {
      hint = 'Resolve the refused files before restoring.';
    } else if (needsGapAck) {
      hint = 'Confirm the journal gaps before restoring.';
    } else if (!applicable) {
      hint = 'Nothing to write or delete for this selection.';
    }
  }

  const restoreBody = direction === 'before'
    ? 'Writes files back to how they were before this run. This changes the working tree; it does not rewind the chat.'
    : 'Re-applies the file changes this run made. This changes the working tree; it does not rewind the chat.';

  const handleApply = () => {
    void (async () => {
      const ok = await apply();
      if (ok) {
        onApplied?.();
        onClose();
      }
    })();
  };

  return (
    <Modal
      onClose={applying ? () => {} : onClose}
      zClass="z-[70]"
      maxWidthClass="max-w-[560px]"
      ariaLabel={title ?? 'Restore workspace files'}
      header={
        <div className="flex items-center gap-3 min-w-0">
          <RotateCcw size={16} className="text-ink/70 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">{title ?? 'Restore workspace files?'}</h2>
            <p className="text-[11px] text-ink/50 truncate" title={subtitle}>{subtitle ?? restoreBody}</p>
          </div>
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-ink/10">
          <button
            type="button"
            onClick={onClose}
            disabled={applying}
            className="px-3.5 py-1.5 rounded-md border border-ink/20 text-xs font-medium text-ink hover:bg-ink/5 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!canApply}
            className="px-3.5 py-1.5 rounded-md bg-ink text-canvas text-xs font-medium hover:bg-ink/90 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
          >
            {applying ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                <span>Restoring…</span>
              </>
            ) : (
              <>
                <RotateCcw size={13} />
                <span>Restore</span>
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="px-5 py-4 space-y-3" data-restore-dialog="">
        <p className="text-[11.5px] leading-relaxed text-ink/65">{restoreBody}</p>
        {loading && (
          <div className="flex items-center gap-2 py-4 text-xs text-ink/55">
            <Loader2 size={14} className="animate-spin" />
            <span>Reading the change journal…</span>
          </div>
        )}
        {!loading && plan && (
          <PlanList
            plan={plan}
            choices={choices}
            onChoice={setChoice}
            acknowledgeGaps={acknowledgeGaps}
            onAcknowledgeGaps={setAcknowledgeGaps}
          />
        )}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-error/30 bg-error/5 px-3 py-2 text-[11px] leading-relaxed text-error-text"
          >
            <AlertTriangle size={13} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1">{error}</span>
          </div>
        )}
        {hint && <p className="text-[11px] text-ink/50">{hint}</p>}
      </div>
    </Modal>
  );
}
