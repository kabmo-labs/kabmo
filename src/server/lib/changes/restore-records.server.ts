/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Turn the reader's merged journal records into planner records: carry the
 * journal's tool attribution, expand nothing yet (the planner does that),
 * resolve the selected records' before/after blobs from the store that wrote
 * them (Kabmo's blobs, omp's blobs, or omp 19's reconstructed hunks), and map
 * journal notes to the plan's explicit gaps.
 */

import { OMP_MAX_BLOB_BYTES } from '@kabmo-labs/kabmo-omp/session-changes/changes';
import { readPatchSides, type OmpPatchSides } from '@kabmo-labs/kabmo-omp/session-changes/changes-patch';
import { MAX_BLOB_BYTES } from '@/server/lib/changes/blobs.server';
import { resolveMergedBlob, type MergedRecord } from '@/server/lib/changes/journal-read.server';
import type { JournalNoteRecord } from '@/server/lib/changes/records';
import { normalizeRestorePath } from '@/shared/lib/changes/restore-path';
import type {
  RestoreBlobSide,
  RestoreGap,
  RestoreJournalRecord,
} from '@/shared/lib/changes/restore-types';
import { contentHash } from '@/shared/lib/fs/content-hash';

export interface ServerRecord extends RestoreJournalRecord {
  store?: MergedRecord['store'];
  mergedIndex?: number;
}

function cheapSide(record: MergedRecord, which: 'before' | 'after'): RestoreBlobSide {
  const key = record[which];
  if (key === null) return { key: null, digest: null, content: null };
  if (key === undefined) {
    if (record.patch) return { key: undefined, reason: 'unreadable' };
    const reason = record.unavailableReason ?? 'too-large';
    const limitBytes = record.store === 'kabmo' ? MAX_BLOB_BYTES : OMP_MAX_BLOB_BYTES;
    return { key: undefined, reason, limitBytes };
  }
  return { key };
}

export function mergedToServerRecord(record: MergedRecord, mergedIndex: number): ServerRecord {
  const existedBefore = record.existedBefore ?? (record.before === null ? false : undefined);
  const existsAfter = record.existsAfter ?? (record.after === null ? false : undefined);
  const op = record.op ?? (existedBefore === false ? 'create' : existsAfter === false ? 'delete' : 'update');
  return {
    at: record.at,
    ...(record.runId ? { runId: record.runId } : {}),
    ...(record.runAt !== undefined ? { runAt: record.runAt } : {}),
    path: record.path,
    ...(record.from ? { from: record.from } : {}),
    op,
    displayPath: record.displayPath,
    tool: record.tool,
    agent: record.agent,
    ...(record.parent ? { parent: record.parent } : {}),
    ...(record.toolCallId ? { toolCallId: record.toolCallId } : {}),
    ...(record.source ? { source: record.source } : {}),
    before: cheapSide(record, 'before'),
    after: cheapSide(record, 'after'),
    store: record.store,
    mergedIndex,
  };
}

async function resolveSelectedRecord(
  sessionId: string,
  record: ServerRecord,
  merged: readonly MergedRecord[],
  patchSides: readonly (OmpPatchSides | undefined)[] | undefined,
): Promise<RestoreJournalRecord> {
  const source = record.mergedIndex !== undefined ? merged[record.mergedIndex] : undefined;
  if (source?.patch && source.store === 'omp' && record.mergedIndex !== undefined) {
    const sides = patchSides?.[record.mergedIndex];
    if (!sides) {
      return {
        ...record,
        before: { key: undefined, reason: 'unreadable' },
        after: { key: undefined, reason: 'unreadable' },
      };
    }
    const toSide = async (text: string | null, which: string): Promise<RestoreBlobSide> => text === null
      ? { key: null, digest: null, content: null }
      : { key: `patch:${record.mergedIndex}:${which}`, content: text, digest: await contentHash(text) };
    return {
      ...record,
      before: await toSide(sides.before, 'before'),
      after: await toSide(sides.after, 'after'),
    };
  }
  const store = source?.store ?? record.store ?? 'kabmo';
  const resolveSide = async (side: RestoreBlobSide): Promise<RestoreBlobSide> => {
    if (side.key === null) return { key: null, digest: null, content: null };
    if (side.key === undefined) {
      return {
        key: undefined,
        reason: side.reason ?? source?.unavailableReason ?? 'too-large',
        ...(side.limitBytes !== undefined ? { limitBytes: side.limitBytes } : {}),
      };
    }
    const text = await resolveMergedBlob(sessionId, store, side.key);
    if (text === undefined) return { key: side.key, reason: 'pruned' };
    if (text === null) return { key: side.key, reason: 'unreadable' };
    return { key: side.key, content: text, digest: await contentHash(text) };
  };
  const [before, after] = await Promise.all([resolveSide(record.before), resolveSide(record.after)]);
  return { ...record, before, after };
}

export async function resolveSelectedRecords(
  sessionId: string,
  selected: readonly ServerRecord[],
  merged: readonly MergedRecord[],
): Promise<RestoreJournalRecord[]> {
  const patchNeeded = selected.some(
    (record) => record.mergedIndex !== undefined
      && merged[record.mergedIndex]?.store === 'omp'
      && merged[record.mergedIndex]?.patch !== undefined,
  );
  const patchSides = patchNeeded ? await readPatchSides(sessionId, merged.map((record) => record.patch)) : undefined;
  const resolved: RestoreJournalRecord[] = [];
  for (const record of selected) {
    resolved.push(await resolveSelectedRecord(sessionId, record, merged, patchSides));
  }
  return resolved;
}

export function notesToGaps(notes: readonly JournalNoteRecord[]): RestoreGap[] {
  const gaps: RestoreGap[] = [];
  for (const note of notes) {
    if (note.reason === 'restore' || note.source === 'restore') continue;
    const detail = note.detail;
    let path: string | undefined;
    if (detail && (detail.startsWith('/') || /^[A-Za-z]:[\\/]/.test(detail))) {
      path = normalizeRestorePath(detail) ?? undefined;
    }
    gaps.push({
      at: note.at,
      reason: note.reason,
      ...(detail ? { detail } : {}),
      ...(note.runId ? { runId: note.runId } : {}),
      ...(note.runAt !== undefined ? { runAt: note.runAt } : {}),
      ...(path ? { path } : {}),
    });
  }
  return gaps;
}
