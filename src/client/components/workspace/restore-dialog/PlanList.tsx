/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The restore confirmation's plan list: every write, delete, folder, conflict,
 * gap and skip the server planned, with the per-conflict choice controls.
 */

import { AlertTriangle, FilePlus2, FilePenLine, FolderPlus, Trash2 } from 'lucide-preact';
import type {
  RestorePlanAction,
  RestorePlanBody,
} from '@/client/hooks/workspace/restore-changes';
import type { RestoreConflictChoice } from '@/shared/lib/changes/restore-types';
import { CHECKBOX_CLASS } from '@/client/components/common/checkbox/style';

interface PlanListProps {
  plan: RestorePlanBody;
  choices: Record<string, RestoreConflictChoice>;
  onChoice: (path: string, choice: RestoreConflictChoice) => void;
  acknowledgeGaps: boolean;
  onAcknowledgeGaps: (value: boolean) => void;
}

const CONFLICT_OPTIONS: Array<{ value: RestoreConflictChoice; label: string }> = [
  { value: 'overwrite', label: 'Overwrite' },
  { value: 'skip', label: 'Skip' },
  { value: 'backup', label: 'Save backup (.restore-backup-*)' },
];

function writeLabel(action: RestorePlanAction): string {
  if (action.backupOf) return 'Backup';
  if (action.overwroteConflict) return 'Overwrite';
  if (action.hasPriorContent === false) return 'Create';
  return 'Write';
}

function sizeLabel(bytes: number | undefined): string {
  if (bytes === undefined) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ActionRow({ action }: { action: RestorePlanAction }) {
  const isWrite = action.kind === 'write';
  const isDelete = action.kind === 'delete';
  const icon = isWrite
    ? (action.backupOf ? <FilePenLine size={12} className="shrink-0 text-warning-text" /> : <FilePlus2 size={12} className="shrink-0 text-success-text" />)
    : isDelete
      ? <Trash2 size={12} className="shrink-0 text-error-text" />
      : <FolderPlus size={12} className="shrink-0 text-ink/50" />;
  const label = isWrite ? writeLabel(action) : isDelete ? 'Delete' : 'Make folder';
  return (
    <li className="flex items-center gap-2 py-0.5 text-[11.5px]">
      {icon}
      <span className="w-[74px] shrink-0 font-medium text-ink/70">{label}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-ink/80" title={action.path}>{action.displayPath}</span>
      {isWrite && action.overwroteConflict && !action.backupOf && (
        <span className="shrink-0 rounded border border-warning/30 bg-warning/10 px-1 text-[10px] text-warning-text">overwrites drift</span>
      )}
      {isWrite && action.bytes !== undefined && (
        <span className="shrink-0 font-mono text-[10px] text-ink/40">{sizeLabel(action.bytes)}</span>
      )}
    </li>
  );
}

export function PlanList({ plan, choices, onChoice, acknowledgeGaps, onAcknowledgeGaps }: PlanListProps) {
  const actions = plan.actions ?? [];
  const writes = actions.filter((action) => action.kind === 'write' || action.kind === 'delete' || action.kind === 'mkdir');
  const conflicts = actions.filter((action) => action.kind === 'conflict');
  const skips = actions.filter((action) => action.kind === 'skip');
  const gaps = plan.gaps ?? [];
  const backupCount = actions.filter((action) => action.kind === 'write' && action.backupOf).length;

  return (
    <div className="space-y-4">
      {plan.summary && (
        <p className="text-[11.5px] text-ink/60">
          {plan.summary.writes} write{plan.summary.writes === 1 ? '' : 's'}
          {plan.summary.deletes > 0 && `, ${plan.summary.deletes} delete${plan.summary.deletes === 1 ? '' : 's'}`}
          {plan.summary.mkdirs > 0 && `, ${plan.summary.mkdirs} folder${plan.summary.mkdirs === 1 ? '' : 's'}`}
          {plan.summary.conflicts > 0 && `, ${plan.summary.conflicts} conflict${plan.summary.conflicts === 1 ? '' : 's'}`}
          {backupCount > 0 && `, ${backupCount} backup${backupCount === 1 ? '' : 's'}`}.
        </p>
      )}

      {writes.length > 0 && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink/50">Changes</h3>
          <ul className="rounded-md border border-ink/10 bg-canvas/40 px-2.5 py-1.5">
            {writes.map((action) => <ActionRow key={`${action.kind}:${action.path}`} action={action} />)}
          </ul>
        </section>
      )}

      {conflicts.length > 0 && (
        <section>
          <h3 className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-warning-text">
            <AlertTriangle size={12} /> Conflicts — choose per file
          </h3>
          <ul className="space-y-2">
            {conflicts.map((action) => (
              <li key={action.path} className="rounded-md border border-warning/30 bg-warning/5 px-2.5 py-2">
                <div className="font-mono text-[11.5px] text-ink" title={action.path}>{action.displayPath}</div>
                {action.detail && <p className="mt-0.5 text-[11px] text-ink/60">{action.detail}</p>}
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label={`How to restore ${action.displayPath}`}>
                  {CONFLICT_OPTIONS.map((option) => {
                    const selected = choices[action.path] === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onChoice(action.path, option.value)}
                        className={`rounded border px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                          selected
                            ? 'border-ink bg-ink text-canvas'
                            : 'border-ink/20 text-ink/70 hover:bg-ink/5 hover:text-ink'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {skips.length > 0 && (
        <section>
          <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink/50">Skipped</h3>
          <ul className="space-y-1 rounded-md border border-ink/10 bg-canvas/40 px-2.5 py-1.5">
            {skips.map((action, index) => (
              <li key={`${action.path}:${action.reason ?? index}`} className="text-[11px] leading-relaxed text-ink/65">
                <span className="font-mono text-ink/80">{action.displayPath}</span>
                {action.detail ? ` — ${action.detail}` : action.reason ? ` — ${action.reason}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {gaps.length > 0 && (
        <section className="rounded-md border border-warning/30 bg-warning/5 px-2.5 py-2">
          <h3 className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-warning-text">
            <AlertTriangle size={12} /> Journal gaps
          </h3>
          <ul className="space-y-1 text-[11px] leading-relaxed text-ink/70">
            {gaps.map((gap, index) => (
              <li key={`${gap.at}:${gap.reason}:${index}`}>
                <span className="font-medium text-ink/80">{gap.reason}</span>
                {gap.detail ? ` — ${gap.detail}` : ''}
              </li>
            ))}
          </ul>
          <label className="mt-2 flex items-start gap-2 text-[11px] text-ink/75 cursor-pointer">
            <input
              type="checkbox"
              checked={acknowledgeGaps}
              onChange={(event) => onAcknowledgeGaps(event.currentTarget.checked)}
              className={`mt-0.5 ${CHECKBOX_CLASS}`}
            />
            <span>Restore only the captured changes anyway; the journal did not see every write in this window.</span>
          </label>
        </section>
      )}

      {writes.length === 0 && conflicts.length === 0 && skips.length === 0 && (
        <p className="text-[11.5px] text-ink/60">Nothing to restore for this selection.</p>
      )}
    </div>
  );
}
