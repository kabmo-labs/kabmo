/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Server executor for M30 workspace restore: resolve the selected journal
 * records from the blob stores, snapshot the current workspace, run the pure
 * planner, and apply the plan atomically.
 *
 * Apply is gated by three contract rules:
 *   1. the session must be idle (or the caller confirms it is okay to race);
 *   2. `planDigest` from a dry-run must still match the freshly computed plan,
 *      so a file or journal edit between preview and apply refuses with 409;
 *   3. missing blobs, symlinks and unresolved drift conflicts are refusals, not
 *      best-effort writes.
 *
 * Every applied restore appends a journal note (source `restore`, original
 * tool attribution retained) plus one `change` record per touched file with
 * `source: 'restore'`, then emits the existing `workspace-dirty` realtime
 * signal so open files, search and git panels refresh.
 */

import fsp from 'node:fs/promises';
import path from 'node:path';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { ChangeJournal } from '@/server/lib/changes/journal.server';
import { readJournalNotes, readMergedRecords } from '@/server/lib/changes/journal-read.server';
import {
  mergedToServerRecord,
  notesToGaps,
  resolveSelectedRecords,
  type ServerRecord,
} from '@/server/lib/changes/restore-records.server';
import { applyRestoreFiles, RestoreFsError, snapshotRestoreTarget } from '@/server/lib/changes/restore-fs.server';
import { sessionCwd } from '@/server/lib/changes/sessions.server';
import { getLiveSession } from '@/server/lib/omp/rpc/session-registry';
import {
  isRestorePathStrictlyInside,
  normalizeRestorePath,
  restoreBackupPath,
} from '@/shared/lib/changes/restore-path';
import { planRestore } from '@/shared/lib/changes/restore-plan';
import { selectRestoreRecords } from '@/shared/lib/changes/restore-select';
import type {
  RestoreAction,
  RestoreConflictChoice,
  RestoreConflictPolicy,
  RestoreCurrentEntry,
  RestoreDirection,
  RestoreJournalRecord,
  RestorePlan,
  RestoreScope,
  RestoreSkipReason,
} from '@/shared/lib/changes/restore-types';
import { contentHash } from '@/shared/lib/fs/content-hash';

export interface RestoreOptions {
  scope: RestoreScope;
  direction: RestoreDirection;
  choices?: Record<string, RestoreConflictChoice>;
  conflictPolicy?: RestoreConflictPolicy;
  backupSuffix?: string;
  allowIncomplete?: boolean;
  confirmBusy?: boolean;
}

export interface ApplyRestoreOptions extends RestoreOptions {
  planDigest?: string;
}

export interface RestorePrepared {
  ok: true;
  root: string;
  plan: RestorePlan;
  planDigest: string;
}

export interface RestoreFailure {
  ok: false;
  status: number;
  code: string;
  error: string;
  root?: string;
  plan?: RestorePlan;
  planDigest?: string;
}

export interface RestoreApplied extends RestorePrepared {
  applied: RestoreAction[];
  journalNoteAt?: number;
}

const REFUSAL_SKIPS: Readonly<Partial<Record<RestoreSkipReason, true>>> = {
  'missing-blob': true,
  symlink: true,
  'is-directory': true,
  'parent-not-directory': true,
  'backup-unavailable': true,
  'backup-exists': true,
};

function failure(status: number, code: string, error: string, extra: Partial<RestoreFailure> = {}): RestoreFailure {
  return { ok: false, status, code, error, ...extra };
}

function defaultBackupSuffix(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

export async function prepareSessionRestore(
  sessionId: string,
  options: RestoreOptions,
): Promise<RestorePrepared | RestoreFailure> {
  const cwd = await sessionCwd(sessionId);
  if (!cwd) return failure(404, 'no-workspace', 'The session has no workspace to restore.');
  const root = normalizeRestorePath(cwd) ?? cwd;
  const rootInfo = await fsp.stat(root).catch(() => null);
  if (!rootInfo?.isDirectory()) {
    return failure(404, 'no-workspace', 'The session workspace no longer exists.');
  }

  const merged = await readMergedRecords(sessionId, false);
  const cheapRecords = merged.map((record, index) => mergedToServerRecord(record, index));
  const selection = selectRestoreRecords(cheapRecords, options.scope, root);
  if (selection.invalidScope) {
    return failure(403, selection.invalidScope.reason, selection.invalidScope.detail);
  }
  if (selection.records.length === 0) {
    return failure(404, 'no-changes', 'No journal changes match that selection.');
  }

  const records: RestoreJournalRecord[] = await resolveSelectedRecords(
    sessionId,
    selection.records as ServerRecord[],
    merged,
  );
  const gaps = notesToGaps(await readJournalNotes(sessionId));
  const backupSuffix = options.backupSuffix ?? defaultBackupSuffix();
  const targets = new Set<string>();
  for (const record of records) targets.add(record.path);
  const backupWanted = options.conflictPolicy === 'backup'
    || Object.values(options.choices ?? {}).some((choice) => choice === 'backup');
  if (backupWanted) {
    for (const target of [...targets]) {
      if (isRestorePathStrictlyInside(root, target)) targets.add(restoreBackupPath(target, backupSuffix));
    }
  }
  const current: Record<string, RestoreCurrentEntry> = {};
  const symlinks = new Set<string>();
  for (const target of targets) {
    await snapshotRestoreTarget(root, target, current, symlinks);
  }

  const plan = planRestore({
    workspaceRoot: root,
    records,
    current,
    symlinks: [...symlinks],
    scope: options.scope,
    direction: options.direction,
    ...(options.choices ? { choices: options.choices } : {}),
    ...(options.conflictPolicy ? { conflictPolicy: options.conflictPolicy } : {}),
    gaps,
    backupSuffix,
  });
  const planDigest = await contentHash(plan.fingerprint);

  const blocked = plan.actions.find(
    (action) => action.kind === 'skip' && (action.reason === 'outside-root' || action.reason === 'invalid-path'),
  );
  if (blocked?.kind === 'skip') {
    return failure(403, blocked.reason, blocked.detail, { root, plan, planDigest });
  }
  return { ok: true, root, plan, planDigest };
}

export async function applySessionRestore(
  sessionId: string,
  options: ApplyRestoreOptions,
): Promise<RestoreApplied | RestoreFailure> {
  const live = getLiveSession(sessionId);
  if (live?.isAlive() && live.isRunning() && !options.confirmBusy) {
    return failure(409, 'session-busy', 'The session is still running. Stop it or confirm to restore anyway.');
  }
  if (typeof options.planDigest !== 'string' || options.planDigest.length === 0) {
    return failure(400, 'plan-digest-required', 'Run dry-run first; planDigest is required to apply a restore.');
  }
  const prepared = await prepareSessionRestore(sessionId, options);
  if (!prepared.ok) return prepared;
  const { root, plan, planDigest } = prepared;
  if (planDigest !== options.planDigest) {
    return failure(409, 'plan-changed', 'The workspace or journal changed since the preview. Review the new plan and try again.', {
      root, plan, planDigest,
    });
  }
  const refusal = plan.actions.find(
    (action) => action.kind === 'skip' && REFUSAL_SKIPS[action.reason] === true,
  );
  if (refusal?.kind === 'skip') {
    return failure(409, refusal.reason === 'missing-blob' ? 'missing-blob' : 'restore-blocked', refusal.detail, {
      root, plan, planDigest,
    });
  }
  if (plan.gaps.length > 0 && !options.allowIncomplete) {
    const reasons = [...new Set(plan.gaps.map((gap) => gap.reason))].join(', ');
    return failure(
      409,
      'incomplete-journal',
      `The journal could not capture every change in this window (${reasons}). Review the gaps and confirm to restore only the captured changes.`,
      { root, plan, planDigest },
    );
  }
  const conflicts = plan.actions.filter((action) => action.kind === 'conflict');
  if (conflicts.length > 0) {
    return failure(
      409,
      'conflicts',
      `Choose overwrite, skip, or save a backup for ${conflicts.length} conflicted file${conflicts.length === 1 ? '' : 's'} before restoring.`,
      { root, plan, planDigest },
    );
  }
  const applicable = plan.actions.filter(
    (action): action is Extract<RestoreAction, { kind: 'write' | 'delete' | 'mkdir' }> =>
      action.kind === 'write' || action.kind === 'delete' || action.kind === 'mkdir',
  );
  if (applicable.length === 0) {
    return { ok: true, root, plan, planDigest, applied: [] };
  }

  let applied: RestoreAction[];
  try {
    applied = await applyRestoreFiles(root, applicable);
  } catch (error) {
    if (error instanceof RestoreFsError) {
      return failure(error.status, error.code, error.message, { root, plan, planDigest });
    }
    return failure(500, 'restore-failed', error instanceof Error ? error.message : String(error), {
      root, plan, planDigest,
    });
  }

  const now = Date.now();
  const journal = new ChangeJournal(sessionId, root);
  const fileActions = applied.filter(
    (action): action is Extract<RestoreAction, { kind: 'write' | 'delete' }> =>
      action.kind === 'write' || action.kind === 'delete',
  );
  const attribution = fileActions.find((action) => action.attribution)?.attribution;
  // Plan paths are normalized to `/` for the shared planner; the journal stores
  // host-native absolute paths, matching every capture record it is merged with.
  await journal.recordNote({
    at: now,
    reason: 'restore',
    source: 'restore',
    direction: options.direction,
    detail: `Restored ${fileActions.length} file${fileActions.length === 1 ? '' : 's'} to the ${options.direction} state.`,
    paths: fileActions.map((action) => path.normalize(action.path)),
    ...(attribution?.tool ? { tool: attribution.tool } : {}),
    ...(attribution?.agent ? { agent: attribution.agent } : {}),
  });
  for (const action of fileActions) {
    const attr = action.attribution;
    const before = action.priorContent === undefined ? undefined : action.priorContent;
    const after = action.kind === 'write' ? action.content : null;
    const op: 'create' | 'update' | 'delete' = action.kind === 'delete'
      ? 'delete'
      : action.priorContent === null ? 'create' : 'update';
    await journal.recordChange({
      at: now,
      ...(attr?.toolCallId ? { toolCallId: attr.toolCallId } : {}),
      agent: attr?.agent ?? 'user',
      ...(attr?.parent ? { parent: attr.parent } : {}),
      tool: attr?.tool ?? 'restore',
      op,
      path: path.normalize(action.path),
      displayPath: action.displayPath,
      before,
      after,
      source: 'restore',
    });
  }
  await journal.flush();
  emitRealtimeSignal('workspace-dirty');
  return { ok: true, root, plan, planDigest, applied, journalNoteAt: now };
}
