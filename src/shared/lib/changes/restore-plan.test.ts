/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The restore planner's rules, without a filesystem: net before/after across a
 * run, direction semantics, drift conflicts and missing blobs.
 */

import { describe, expect, test } from 'bun:test';
import { planRestore } from '@/shared/lib/changes/restore-plan';
import type {
  RestoreBlobSide,
  RestoreCurrentEntry,
  RestoreJournalRecord,
  RestorePlan,
} from '@/shared/lib/changes/restore-types';

const ROOT = '/repo';

function present(content: string, digest: string = `d:${content}`): RestoreBlobSide {
  return { key: `k:${content}`, content, digest };
}

function absent(): RestoreBlobSide {
  return { key: null, content: null, digest: null };
}

function missing(reason = 'too-large'): RestoreBlobSide {
  return { key: undefined, reason };
}

function file(content: string, digest: string = `d:${content}`): RestoreCurrentEntry {
  return { exists: true, kind: 'file', content, digest };
}

function dir(): RestoreCurrentEntry {
  return { exists: true, kind: 'directory' };
}

function record(
  overrides: Partial<RestoreJournalRecord> & { path: string },
): RestoreJournalRecord {
  return {
    at: 100,
    runId: 'r1',
    runAt: 90,
    op: 'update',
    tool: 'edit',
    agent: 'Main',
    ...overrides,
    before: overrides.before ?? absent(),
    after: overrides.after ?? absent(),
  };
}

function plan(
  records: RestoreJournalRecord[],
  current: Record<string, RestoreCurrentEntry>,
  extra: Partial<Parameters<typeof planRestore>[0]> = {},
): RestorePlan {
  return planRestore({
    workspaceRoot: ROOT,
    records,
    current,
    scope: { runId: 'r1' },
    direction: 'before',
    ...extra,
  });
}

describe('net change and direction', () => {
  test('edit before writes the pre-change content over the current file', () => {
    const result = plan(
      [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })],
      { [`${ROOT}/a.ts`]: file('new') },
    );
    expect(result.summary).toEqual({ writes: 1, deletes: 0, mkdirs: 0, skips: 0, conflicts: 0, backups: 0 });
    const write = result.actions[0];
    expect(write?.kind).toBe('write');
    if (write?.kind !== 'write') throw new Error('expected write');
    expect(write.path).toBe(`${ROOT}/a.ts`);
    expect(write.content).toBe('old');
    expect(write.digest).toBe('d:old');
    expect(write.priorContent).toBe('new');
  });

  test('after re-applies the run result when the file matches the before state', () => {
    const result = plan(
      [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })],
      { [`${ROOT}/a.ts`]: file('old') },
      { direction: 'after' },
    );
    const write = result.actions[0];
    expect(write?.kind).toBe('write');
    if (write?.kind !== 'write') throw new Error('expected write');
    expect(write.content).toBe('new');
    expect(write.priorContent).toBe('old');
  });

  test('restoring a creation deletes the file', () => {
    const result = plan(
      [record({ op: 'create', path: `${ROOT}/new.ts`, before: absent(), after: present('created') })],
      { [`${ROOT}/new.ts`]: file('created') },
    );
    expect(result.actions).toEqual([{
      kind: 'delete',
      path: `${ROOT}/new.ts`,
      displayPath: 'new.ts',
      priorContent: 'created',
      attribution: { tool: 'edit', agent: 'Main', runId: 'r1', runAt: 90 },
    }]);
  });

  test('restoring a deletion recreates the file and its missing directories first', () => {
    const result = plan(
      [record({ op: 'delete', path: `${ROOT}/src/deep/gone.ts`, before: present('old'), after: absent() })],
      { [`${ROOT}/src`]: dir() },
    );
    expect(result.actions.map((action) => action.kind)).toEqual(['mkdir', 'write']);
    expect(result.actions[0]).toMatchObject({ kind: 'mkdir', path: `${ROOT}/src/deep`, displayPath: 'src/deep' });
    const write = result.actions[1];
    expect(write?.kind).toBe('write');
    if (write?.kind !== 'write') throw new Error('expected write');
    expect(write.content).toBe('old');
    expect(write.priorContent).toBeNull();
  });

  test('a rename pair restores the source and removes the destination', () => {
    const result = plan([
      record({ at: 100, op: 'delete', path: `${ROOT}/old.ts`, before: present('body'), after: absent() }),
      record({ at: 101, op: 'create', path: `${ROOT}/new.ts`, from: `${ROOT}/old.ts`, before: absent(), after: present('body') }),
    ], { [`${ROOT}/new.ts`]: file('body') });
    expect(result.actions.map((action) => `${action.kind}:${action.path}`)).toEqual([
      `write:${ROOT}/old.ts`,
      `delete:${ROOT}/new.ts`,
    ]);
    const write = result.actions[0];
    if (write?.kind !== 'write') throw new Error('expected write');
    expect(write.content).toBe('body');
    const del = result.actions[1];
    if (del?.kind !== 'delete') throw new Error('expected delete');
    expect(del.priorContent).toBe('body');
  });

  test('a single rename record expands in from-then-path order', () => {
    const result = plan([
      record({ op: 'rename', path: `${ROOT}/new.ts`, from: `${ROOT}/old.ts`, before: present('body'), after: present('body') }),
    ], { [`${ROOT}/new.ts`]: file('body') });
    expect(result.actions.map((action) => `${action.kind}:${action.path}`)).toEqual([
      `write:${ROOT}/old.ts`,
      `delete:${ROOT}/new.ts`,
    ]);
  });

  test('multiple edits in a run use the first before and last after', () => {
    const result = plan([
      record({ at: 100, path: `${ROOT}/a.ts`, before: present('v1'), after: present('v2') }),
      record({ at: 101, path: `${ROOT}/a.ts`, before: present('v2'), after: present('v3') }),
    ], { [`${ROOT}/a.ts`]: file('v3') });
    const write = result.actions[0];
    if (write?.kind !== 'write') throw new Error('expected write');
    expect(write.content).toBe('v1');
    expect(write.priorContent).toBe('v3');
  });

  test('a create-then-delete run is a no-change skip', () => {
    const result = plan([
      record({ at: 100, op: 'create', path: `${ROOT}/a.ts`, before: absent(), after: present('x') }),
      record({ at: 101, op: 'delete', path: `${ROOT}/a.ts`, before: present('x'), after: absent() }),
    ], {});
    expect(result.actions[0]).toMatchObject({ kind: 'skip', reason: 'no-change' });
  });

  test('a file already in the target state is skipped, not rewritten', () => {
    const result = plan(
      [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })],
      { [`${ROOT}/a.ts`]: file('old') },
    );
    expect(result.actions[0]).toMatchObject({ kind: 'skip', reason: 'already-matches' });
  });
});

describe('conflicts and missing blobs', () => {
  test('a drifted current digest is a conflict, never a silent write', () => {
    const records = [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })];
    const result = plan(records, { [`${ROOT}/a.ts`]: file('mine', 'd:mine') });
    expect(result.actions).toHaveLength(1);
    expect(result.actions[0]).toMatchObject({
      kind: 'conflict',
      path: `${ROOT}/a.ts`,
      reason: 'current-drifted',
      currentExists: true,
      currentDigest: 'd:mine',
      expectedExists: true,
      expectedDigest: 'd:new',
    });
    expect(result.summary).toMatchObject({ writes: 0, conflicts: 1 });
  });

  test('per-file choices overwrite, skip, and save a backup sibling', () => {
    const records = [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })];
    const current = { [`${ROOT}/a.ts`]: file('mine', 'd:mine') };

    const overwrite = plan(records, current, { choices: { [`${ROOT}/a.ts`]: 'overwrite' } });
    const write = overwrite.actions[0];
    expect(write?.kind).toBe('write');
    if (write?.kind !== 'write') throw new Error('expected write');
    expect(write.content).toBe('old');
    expect(write.priorContent).toBe('mine');
    expect(write.overwroteConflict).toBe(true);

    const skipped = plan(records, current, { choices: { [`${ROOT}/a.ts`]: 'skip' } });
    expect(skipped.actions[0]).toMatchObject({ kind: 'skip', reason: 'conflict-skipped' });

    const backup = plan(records, current, {
      choices: { [`${ROOT}/a.ts`]: 'backup' },
      backupSuffix: '2026',
    });
    expect(backup.actions.map((action) => action.kind)).toEqual(['write', 'write']);
    const first = backup.actions[0];
    if (first?.kind !== 'write') throw new Error('expected backup write');
    expect(first.path).toBe(`${ROOT}/a.ts.restore-backup-2026`);
    expect(first.content).toBe('mine');
    expect(first.backupOf).toBe(`${ROOT}/a.ts`);
    const second = backup.actions[1];
    if (second?.kind !== 'write') throw new Error('expected target write');
    expect(second.content).toBe('old');
    expect(backup.summary.backups).toBe(1);
  });

  test('a backup sibling that already exists refuses the backup', () => {
    const result = plan(
      [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })],
      {
        [`${ROOT}/a.ts`]: file('mine', 'd:mine'),
        [`${ROOT}/a.ts.restore-backup-x`]: file('taken'),
      },
      { choices: { [`${ROOT}/a.ts`]: 'backup' }, backupSuffix: 'x' },
    );
    expect(result.actions[0]).toMatchObject({ kind: 'skip', reason: 'backup-exists' });
  });

  test('a missing previous blob is refused by name, never treated as empty', () => {
    const result = plan(
      [record({ path: `${ROOT}/a.ts`, before: missing('too-large'), after: present('new') })],
      { [`${ROOT}/a.ts`]: file('new') },
    );
    expect(result.actions).toHaveLength(1);
    const action = result.actions[0];
    expect(action?.kind).toBe('skip');
    if (action?.kind !== 'skip') throw new Error('expected skip');
    expect(action.reason).toBe('missing-blob');
    expect(action.detail).toBe('The journal did not capture the previous content of a.ts: too large.');
  });

  test('a missing expected blob is refused too', () => {
    const result = plan(
      [record({ path: `${ROOT}/a.ts`, before: present('old'), after: missing('snapshot-race') })],
      { [`${ROOT}/a.ts`]: file('new') },
    );
    expect(result.actions[0]).toMatchObject({
      kind: 'skip',
      reason: 'missing-blob',
      detail: 'The journal did not capture the resulting content of a.ts: the snapshot raced the write.',
    });
  });
});
