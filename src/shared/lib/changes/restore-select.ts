/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Restore record selection and shared pure helpers: expand rename records,
 * normalize paths, filter by file/run/window, collect journal gaps, and turn
 * missing-blob/drift facts into the sentences the plan carries.
 */

import {
  isRestorePathInside,
  normalizeRestorePath,
  resolveRestorePath,
  restoreRelativePath,
} from '@/shared/lib/changes/restore-path';
import type {
  RestoreAttribution,
  RestoreBlobSide,
  RestoreGap,
  RestoreJournalRecord,
  RestoreSelection,
  RestoreScope,
} from '@/shared/lib/changes/restore-types';

export interface ExpandedRecord extends RestoreJournalRecord {
  displayPath: string;
  order: number;
  invalidPath?: boolean;
}

const ABSENT: RestoreBlobSide = { key: null, digest: null, content: null };

export function sideState(side: RestoreBlobSide): 'present' | 'absent' | 'unavailable' {
  if (side.key === null) return 'absent';
  if (typeof side.content === 'string' && typeof side.digest === 'string') return 'present';
  return 'unavailable';
}

export function attributionOf(record: RestoreJournalRecord): RestoreAttribution | undefined {
  const attribution: RestoreAttribution = {
    ...(record.tool ? { tool: record.tool } : {}),
    ...(record.agent ? { agent: record.agent } : {}),
    ...(record.parent ? { parent: record.parent } : {}),
    ...(record.toolCallId ? { toolCallId: record.toolCallId } : {}),
    ...(record.runId ? { runId: record.runId } : {}),
    ...(record.runAt !== undefined ? { runAt: record.runAt } : {}),
  };
  return Object.keys(attribution).length > 0 ? attribution : undefined;
}

function displayFor(root: string, rawPath: string, fallback?: string): string {
  const normalized = normalizeRestorePath(rawPath);
  if (normalized && isRestorePathInside(root, normalized)) {
    const relative = restoreRelativePath(root, normalized);
    if (relative) return relative;
  }
  return fallback ?? normalized ?? rawPath;
}

export function expandRecords(records: readonly RestoreJournalRecord[], root: string): ExpandedRecord[] {
  const expanded: ExpandedRecord[] = [];
  let order = 0;
  const add = (record: Omit<RestoreJournalRecord, 'path' | 'from'> & { path: string; from?: string; fallbackDisplay?: string; invalidPath?: boolean }): void => {
    const normalized = normalizeRestorePath(record.path);
    const path = normalized ?? record.path;
    const invalidPath = record.invalidPath || normalized === null;
    expanded.push({
      ...record,
      path,
      ...(record.from !== undefined ? { from: normalizeRestorePath(record.from) ?? record.from } : {}),
      displayPath: invalidPath ? (record.fallbackDisplay ?? record.path) : displayFor(root, path, record.fallbackDisplay),
      order: order++,
      ...(invalidPath ? { invalidPath: true } : {}),
    });
  };
  for (const record of records) {
    if (record.op === 'rename' && record.from) {
      add({
        ...record,
        op: 'delete',
        path: record.from,
        before: record.before,
        after: ABSENT,
        fallbackDisplay: record.displayPath,
      });
      add({
        ...record,
        op: 'create',
        path: record.path,
        from: record.from,
        before: ABSENT,
        after: record.after,
        fallbackDisplay: record.displayPath,
      });
      continue;
    }
    add({ ...record, fallbackDisplay: record.displayPath });
  }
  expanded.sort((a, b) => a.at - b.at || a.order - b.order);
  return expanded;
}

/**
 * Expand renames, normalize paths and keep only the records the scope selects.
 * Split out so the server resolves blobs for the selected records only.
 */
export function selectRestoreRecords(
  records: readonly RestoreJournalRecord[],
  scope: RestoreScope,
  workspaceRoot: string,
): RestoreSelection {
  const root = normalizeRestorePath(workspaceRoot) ?? workspaceRoot;
  let targetPath: string | undefined;
  if (scope.path !== undefined) {
    const raw = scope.path;
    const normalized = normalizeRestorePath(raw);
    if (!normalized) {
      return {
        records: [],
        invalidScope: {
          raw,
          reason: 'invalid-path',
          detail: `The path ${JSON.stringify(raw)} is not a safe workspace path.`,
        },
      };
    }
    const resolved = resolveRestorePath(root, raw);
    if (!resolved) {
      return {
        records: [],
        invalidScope: {
          raw,
          reason: 'outside-root',
          detail: `The path ${JSON.stringify(raw)} is outside the session workspace.`,
        },
      };
    }
    targetPath = resolved;
  }

  const expanded = expandRecords(records, root);
  const hasWindow = scope.from !== undefined || scope.to !== undefined;
  const runIds = new Set<string>();
  if (scope.runId) runIds.add(scope.runId);
  else if (hasWindow) {
    for (const record of expanded) {
      if (!record.runId) continue;
      if (scope.from !== undefined && record.at < scope.from) continue;
      if (scope.to !== undefined && record.at > scope.to) continue;
      runIds.add(record.runId);
    }
  }
  const inWindow = (at: number): boolean =>
    (scope.from === undefined || at >= scope.from) && (scope.to === undefined || at <= scope.to);
  const matchesTiming = (record: { at: number; runId?: string }): boolean => {
    if (scope.runId) return record.runId === scope.runId;
    if (hasWindow) return inWindow(record.at) || (record.runId !== undefined && runIds.has(record.runId));
    return true;
  };
  const selected = expanded.filter(
    (record) => matchesTiming(record) && (!targetPath || record.path === targetPath),
  );
  return { records: selected, ...(targetPath ? { targetPath } : {}) };
}

export function selectGaps(
  root: string,
  gaps: readonly RestoreGap[],
  scope: RestoreScope,
  targetPath: string | undefined,
  runIds: ReadonlySet<string>,
): RestoreGap[] {
  const hasWindow = scope.from !== undefined || scope.to !== undefined;
  return gaps.filter((gap) => {
    if (scope.runId) {
      if (gap.runId !== scope.runId) return false;
    } else if (hasWindow) {
      const inRange = (scope.from === undefined || gap.at >= scope.from) && (scope.to === undefined || gap.at <= scope.to);
      const byRun = gap.runId !== undefined && runIds.has(gap.runId);
      if (!inRange && !byRun) return false;
    }
    if (targetPath) {
      if (!gap.path) return false;
      const normalized = normalizeRestorePath(gap.path);
      if (normalized !== targetPath && normalizeRestorePath(`${root}/${gap.path}`) !== targetPath) return false;
    }
    return true;
  });
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export function reasonText(side: RestoreBlobSide): string {
  switch (side.reason) {
    case 'too-large':
      return 'too large';
    case 'snapshot-race':
      return 'the snapshot raced the write';
    case 'pruned':
      return 'the stored blob was pruned or is missing';
    case 'unreadable':
      return 'the stored content could not be read';
    default:
      return side.reason || 'not captured';
  }
}

export function missingBlobMessage(displayPath: string, label: string, side: RestoreBlobSide): string {
  return `The journal did not capture the ${label} content of ${displayPath}: ${reasonText(side)}.`;
}

export function conflictDetail(
  displayPath: string,
  currentExists: boolean,
  currentDigest: string | null,
  expectedState: 'present' | 'absent',
  expectedSide: RestoreBlobSide,
): string {
  if (!currentExists && expectedState === 'present') {
    return `${displayPath} was removed after the run; restoring would write over a missing file.`;
  }
  if (currentExists && expectedState === 'absent') {
    return `${displayPath} was created after the run; restoring would delete it.`;
  }
  const current = currentDigest ? currentDigest.slice(0, 12) : 'unknown';
  const expected = expectedState === 'present' && expectedSide.digest ? expectedSide.digest.slice(0, 12) : 'absent';
  return `${displayPath} changed after the run (current ${current}, expected ${expected}).`;
}
