/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Per-path restore planning: direction semantics, drift conflict/choice
 * handling, missing-blob refusal, parent directory checks and action order.
 */

import {
  isRestorePathStrictlyInside,
  normalizeRestorePath,
  restoreAncestors,
  restoreBackupPath,
  restoreRelativePath,
} from '@/shared/lib/changes/restore-path';
import {
  attributionOf,
  byteLength,
  conflictDetail,
  missingBlobMessage,
  sideState,
} from '@/shared/lib/changes/restore-select';
import type {
  RestoreAction,
  RestoreConflictChoice,
  RestoreConflictPolicy,
  RestoreCurrentEntry,
  RestoreDirection,
  RestoreJournalRecord,
  RestoreSkipReason,
} from '@/shared/lib/changes/restore-types';

export interface PathContext {
  root: string;
  path: string;
  displayPath: string;
  current: Readonly<Record<string, RestoreCurrentEntry>>;
  symlinks: ReadonlySet<string>;
  direction: RestoreDirection;
  choices: Readonly<Record<string, RestoreConflictChoice | undefined>>;
  conflictPolicy: RestoreConflictPolicy;
  backupSuffix: string;
}

export function planPath(
  records: readonly RestoreJournalRecord[],
  ctx: PathContext,
  invalidPath?: boolean,
): RestoreAction[] {
  const { root, path, displayPath, current, symlinks } = ctx;
  const skip = (reason: RestoreSkipReason, detail: string): RestoreAction => ({
    kind: 'skip', path, displayPath, reason, detail,
  });
  if (invalidPath || !normalizeRestorePath(path)) {
    return [skip('invalid-path', `The journal path ${JSON.stringify(path)} is not a safe workspace path.`)];
  }
  if (!isRestorePathStrictlyInside(root, path)) {
    return [skip('outside-root', `${displayPath} is outside the session workspace and cannot be restored.`)];
  }
  const isSymlink = (candidate: string): boolean =>
    symlinks.has(candidate) || current[candidate]?.kind === 'symlink';
  if (isSymlink(path)) {
    return [skip('symlink', `${displayPath} is a symlink; refusing to write through or replace it.`)];
  }
  const ancestors = restoreAncestors(root, path);
  const symlinkAncestor = ancestors.find(isSymlink);
  if (symlinkAncestor) {
    const relative = restoreRelativePath(root, symlinkAncestor);
    return [skip('symlink', `${displayPath} passes through the symlink ${relative}; refusing to write.`)];
  }
  const entry = current[path] ?? { exists: false };
  if (entry.exists && entry.kind === 'directory') {
    return [skip('is-directory', `${displayPath} is a directory, not a file.`)];
  }
  for (const ancestor of ancestors) {
    const ancestorEntry = current[ancestor];
    if (!ancestorEntry?.exists || !ancestorEntry.kind || ancestorEntry.kind === 'directory') continue;
    if (ancestorEntry.kind === 'symlink') {
      return [skip('symlink', `${displayPath} passes through a symlink; refusing to write.`)];
    }
    return [skip('parent-not-directory', `Cannot restore ${displayPath}: ${restoreRelativePath(root, ancestor)} is not a directory.`)];
  }

  const first = records[0]!;
  const last = records[records.length - 1]!;
  const before = first.before;
  const after = last.after;
  const beforeState = sideState(before);
  const afterState = sideState(after);
  const targetSide = ctx.direction === 'before' ? before : after;
  const expectedSide = ctx.direction === 'before' ? after : before;
  const targetState = ctx.direction === 'before' ? beforeState : afterState;
  const expectedState = ctx.direction === 'before' ? afterState : beforeState;
  const targetLabel = ctx.direction === 'before' ? 'previous' : 'resulting';
  const expectedLabel = ctx.direction === 'before' ? 'resulting' : 'previous';

  if (targetState === 'unavailable') {
    return [skip('missing-blob', missingBlobMessage(displayPath, targetLabel, targetSide))];
  }
  if (expectedState === 'unavailable') {
    return [skip('missing-blob', missingBlobMessage(displayPath, expectedLabel, expectedSide))];
  }
  if (beforeState === 'absent' && afterState === 'absent') {
    return [skip('no-change', `${displayPath} has no net change in this selection.`)];
  }
  if (beforeState === 'present' && afterState === 'present' && before.digest === after.digest) {
    return [skip('no-change', `${displayPath} was restored to its original content in this selection.`)];
  }

  const currentExists = entry.exists && entry.kind !== 'directory' && entry.kind !== 'symlink';
  const currentDigest = currentExists && typeof entry.digest === 'string' ? entry.digest : null;
  const currentContent = currentExists ? (typeof entry.content === 'string' ? entry.content : undefined) : null;
  const matchesTarget = targetState === 'absent'
    ? !currentExists
    : currentExists && currentDigest !== null && currentDigest === targetSide.digest;
  if (matchesTarget) {
    return [skip('already-matches', `${displayPath} already matches the ${ctx.direction} state.`)];
  }
  const expectedPresent = expectedState === 'present' && typeof expectedSide.digest === 'string';
  const matchesExpected = expectedState === 'absent'
    ? !currentExists
    : currentExists && currentDigest !== null && expectedPresent && currentDigest === expectedSide.digest;
  const hadConflict = !matchesExpected;
  const attribution = attributionOf(last);
  let backupWrite: RestoreAction | undefined;

  if (hadConflict) {
    const choice = ctx.choices[path] ?? ctx.conflictPolicy;
    const detail = conflictDetail(displayPath, currentExists, currentDigest, expectedState, expectedSide);
    if (choice === 'refuse') {
      return [{
        kind: 'conflict',
        path,
        displayPath,
        reason: 'current-drifted',
        detail,
        currentExists,
        currentDigest,
        expectedExists: expectedState === 'present',
        expectedDigest: expectedState === 'present' && typeof expectedSide.digest === 'string' ? expectedSide.digest : null,
      }];
    }
    if (choice === 'skip') return [skip('conflict-skipped', detail)];
    if (choice === 'backup' && currentExists) {
      if (typeof currentContent !== 'string' || currentDigest === null) {
        return [skip('backup-unavailable', `Cannot save a backup of ${displayPath}: its current content could not be read.`)];
      }
      const backupPath = restoreBackupPath(path, ctx.backupSuffix);
      const backupEntry = current[backupPath] ?? { exists: false };
      if (!isRestorePathStrictlyInside(root, backupPath) || isSymlink(backupPath) || backupEntry.exists) {
        return [skip('backup-exists', `Cannot save a backup of ${displayPath}: ${restoreRelativePath(root, backupPath)} already exists or is unsafe.`)];
      }
      backupWrite = {
        kind: 'write',
        path: backupPath,
        displayPath: restoreRelativePath(root, backupPath),
        content: currentContent,
        digest: currentDigest,
        bytes: byteLength(currentContent),
        priorContent: null,
        backupOf: path,
        attribution,
      };
    }
  }

  if (targetState === 'absent') {
    const action: RestoreAction = {
      kind: 'delete',
      path,
      displayPath,
      ...(typeof currentContent === 'string' ? { priorContent: currentContent } : {}),
      ...(hadConflict ? { overwroteConflict: true } : {}),
      ...(attribution ? { attribution } : {}),
    };
    return backupWrite ? [backupWrite, action] : [action];
  }

  const mkdirActions: RestoreAction[] = [];
  for (const ancestor of ancestors) {
    const ancestorEntry = current[ancestor];
    if (!ancestorEntry || !ancestorEntry.exists) {
      mkdirActions.push({ kind: 'mkdir', path: ancestor, displayPath: restoreRelativePath(root, ancestor) });
      continue;
    }
    if (ancestorEntry.kind === 'directory') continue;
    return [skip('symlink', `${displayPath} passes through a symlink; refusing to write.`)];
  }
  const write: RestoreAction = {
    kind: 'write',
    path,
    displayPath,
    content: targetSide.content as string,
    digest: targetSide.digest as string,
    bytes: byteLength(targetSide.content as string),
    priorContent: currentExists
      ? (typeof currentContent === 'string' ? currentContent : undefined)
      : null,
    ...(hadConflict ? { overwroteConflict: true } : {}),
    ...(attribution ? { attribution } : {}),
  };
  return [...mkdirActions, ...(backupWrite ? [backupWrite] : []), write];
}
