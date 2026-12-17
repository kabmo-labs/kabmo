/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The pure plan for restoring workspace files from the change journal.
 *
 * Given the journal records (with each side resolved to content/digest when the
 * blob store could produce it), the current workspace snapshot and the selected
 * unit, return ordered actions: mkdir, write, delete, conflict, skip. No I/O
 * happens here, so the rules are testable without a filesystem:
 *
 * - the unit is one file, one run window (`runId` or time window), or every
 *   record in a window; the net change is the first record's `before` to the
 *   last record's `after`;
 * - `before` restores the pre-change state (a creation becomes a delete),
 *   `after` re-applies the run's result;
 * - a side the journal did not capture (`key: undefined`) is refused by name,
 *   never treated as an empty file;
 * - the current digest is compared with the journal's expected side; drift is
 *   a conflict (skip / overwrite / `.restore-backup-*` are explicit choices),
 *   never a silent overwrite;
 * - every target must stay inside the workspace root, symlinks are refused and
 *   missing parent directories become mkdir actions before the write.
 */

import { planPath } from '@/shared/lib/changes/restore-actions';
import {
  normalizeRestorePath,
  restoreAncestors,
  restoreRelativePath,
} from '@/shared/lib/changes/restore-path';
import {
  expandRecords,
  selectGaps,
  selectRestoreRecords,
  type ExpandedRecord,
} from '@/shared/lib/changes/restore-select';
import type {
  RestoreAction,
  RestoreBlobSide,
  RestorePlan,
  RestorePlanInput,
  RestorePlanSummary,
} from '@/shared/lib/changes/restore-types';

function sideFingerprint(side: RestoreBlobSide): Record<string, unknown> {
  return {
    key: side.key === undefined ? 'missing' : side.key,
    digest: side.digest ?? null,
    reason: side.reason ?? null,
  };
}

function summarize(actions: readonly RestoreAction[]): RestorePlanSummary {
  const summary: RestorePlanSummary = { writes: 0, deletes: 0, mkdirs: 0, skips: 0, conflicts: 0, backups: 0 };
  for (const action of actions) {
    if (action.kind === 'write') {
      summary.writes += 1;
      if (action.backupOf) summary.backups += 1;
    } else if (action.kind === 'delete') summary.deletes += 1;
    else if (action.kind === 'mkdir') summary.mkdirs += 1;
    else if (action.kind === 'skip') summary.skips += 1;
    else summary.conflicts += 1;
  }
  return summary;
}

export function planRestore(input: RestorePlanInput): RestorePlan {
  const root = normalizeRestorePath(input.workspaceRoot) ?? input.workspaceRoot;
  const selection = selectRestoreRecords(input.records, input.scope, root);
  const symlinks = new Set((input.symlinks ?? []).map((p) => normalizeRestorePath(p) ?? p));
  const selectionGaps = selectGaps(
    root,
    input.gaps ?? [],
    input.scope,
    selection.targetPath,
    new Set(selection.records.map((r) => r.runId).filter((id): id is string => Boolean(id))),
  );

  if (selection.invalidScope) {
    const action: RestoreAction = {
      kind: 'skip',
      path: selection.invalidScope.raw,
      displayPath: selection.invalidScope.raw,
      reason: selection.invalidScope.reason,
      detail: selection.invalidScope.detail,
    };
    return {
      workspaceRoot: root,
      direction: input.direction,
      scope: input.scope,
      actions: [action],
      gaps: [],
      complete: true,
      fingerprint: JSON.stringify({ v: 1, root, direction: input.direction, invalidScope: selection.invalidScope }),
      summary: summarize([action]),
    };
  }

  const expanded = expandRecords(selection.records, root);
  const byPath = new Map<string, ExpandedRecord[]>();
  for (const record of expanded) {
    const list = byPath.get(record.path);
    if (list) list.push(record);
    else byPath.set(record.path, [record]);
  }
  const paths = [...byPath.keys()].sort((a, b) => a.localeCompare(b));
  const choices = input.choices ?? {};
  const conflictPolicy = input.conflictPolicy ?? 'refuse';
  const backupSuffix = input.backupSuffix ?? 'saved';
  const mkdirs = new Map<string, RestoreAction>();
  const writes: RestoreAction[] = [];
  const deletes: RestoreAction[] = [];
  const conflicts: RestoreAction[] = [];
  const skips: RestoreAction[] = [];

  for (const path of paths) {
    const list = byPath.get(path)!;
    const invalidPath = list.some((record) => record.invalidPath);
    const displayPath = list[list.length - 1]!.displayPath;
    const actions = planPath(list, {
      root,
      path,
      displayPath,
      current: input.current,
      symlinks,
      direction: input.direction,
      choices,
      conflictPolicy,
      backupSuffix,
    }, invalidPath);
    for (const action of actions) {
      if (action.kind === 'mkdir') {
        if (!mkdirs.has(action.path)) mkdirs.set(action.path, action);
      } else if (action.kind === 'write') writes.push(action);
      else if (action.kind === 'delete') deletes.push(action);
      else if (action.kind === 'conflict') conflicts.push(action);
      else skips.push(action);
    }
  }

  const mkdirActions = [...mkdirs.values()].sort((a, b) => {
    const depth = (p: string) => restoreRelativePath(root, p).split('/').length;
    return depth(a.path) - depth(b.path) || a.path.localeCompare(b.path);
  });
  const actions: RestoreAction[] = [...mkdirActions, ...writes, ...deletes, ...conflicts, ...skips];

  const fingerprint = JSON.stringify({
    v: 1,
    root,
    direction: input.direction,
    scope: selection.targetPath
      ? { path: selection.targetPath, runId: input.scope.runId ?? null, from: input.scope.from ?? null, to: input.scope.to ?? null }
      : { runId: input.scope.runId ?? null, from: input.scope.from ?? null, to: input.scope.to ?? null },
    gaps: selectionGaps.map((gap) => ({
      at: gap.at, reason: gap.reason, detail: gap.detail ?? null, path: gap.path ?? null, runId: gap.runId ?? null,
    })),
    paths: paths.map((path) => {
      const list = byPath.get(path)!;
      const first = list[0]!;
      const last = list[list.length - 1]!;
      const entry = input.current[path] ?? { exists: false };
      return {
        path,
        before: sideFingerprint(first.before),
        after: sideFingerprint(last.after),
        current: {
          exists: Boolean(entry.exists),
          kind: entry.kind ?? (entry.exists ? 'file' : null),
          digest: entry.digest ?? null,
        },
        ancestors: restoreAncestors(root, path).map((ancestor) => ({
          path: ancestor,
          exists: Boolean(input.current[ancestor]?.exists),
          kind: input.current[ancestor]?.kind ?? (input.current[ancestor]?.exists ? 'file' : null),
          symlink: symlinks.has(ancestor),
        })),
        symlink: symlinks.has(path),
      };
    }),
  });

  return {
    workspaceRoot: root,
    direction: input.direction,
    scope: input.scope,
    actions,
    gaps: selectionGaps,
    complete: selectionGaps.length === 0,
    fingerprint,
    summary: summarize(actions),
  };
}
