/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Planner path safety, directory creation, journal gaps and fingerprint rules.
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

describe('path safety', () => {
  test('a journal path outside the workspace root is refused', () => {
    const result = plan(
      [record({ path: '/etc/passwd', before: present('a'), after: present('b') })],
      {},
    );
    expect(result.actions[0]).toMatchObject({ kind: 'skip', reason: 'outside-root' });
  });

  test('a traversal segment is refused even when it would land inside the root', () => {
    const result = plan(
      [record({ path: `${ROOT}/src/../a.ts`, before: present('old'), after: present('new') })],
      {},
    );
    expect(result.actions[0]).toMatchObject({ kind: 'skip', reason: 'invalid-path' });
  });

  test('an out-of-root scope path is refused', () => {
    const records = [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })];
    const escaped = plan(records, {}, { scope: { path: '../escape.ts' } });
    expect(escaped.actions[0]).toMatchObject({ kind: 'skip', reason: 'invalid-path' });
    const outside = plan(records, {}, { scope: { path: '/etc/passwd' } });
    expect(outside.actions[0]).toMatchObject({ kind: 'skip', reason: 'outside-root' });
    const inside = plan(records, { [`${ROOT}/a.ts`]: file('new') }, { scope: { path: 'a.ts' } });
    expect(inside.actions[0]?.kind).toBe('write');
  });

  test('a symlink target or ancestor is refused', () => {
    const records = [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })];
    const linkTarget = plan(records, {
      [`${ROOT}/a.ts`]: { exists: true, kind: 'symlink' },
    });
    expect(linkTarget.actions[0]).toMatchObject({ kind: 'skip', reason: 'symlink' });

    const ancestor = plan(
      [record({ path: `${ROOT}/link/a.ts`, before: present('old'), after: present('new') })],
      {},
      { symlinks: [`${ROOT}/link`] },
    );
    expect(ancestor.actions[0]).toMatchObject({ kind: 'skip', reason: 'symlink' });
  });

  test('a directory target and a file parent are refused', () => {
    const records = [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })];
    const targetDir = plan(records, { [`${ROOT}/a.ts`]: dir() });
    expect(targetDir.actions[0]).toMatchObject({ kind: 'skip', reason: 'is-directory' });

    const parentFile = plan(
      [record({ path: `${ROOT}/p/a.ts`, before: present('old'), after: present('new') })],
      { [`${ROOT}/p`]: file('not a dir'), [`${ROOT}/p/a.ts`]: file('new') },
    );
    expect(parentFile.actions[0]).toMatchObject({ kind: 'skip', reason: 'parent-not-directory' });
  });

  test('missing parent directories are deduplicated and ordered shallow to deep', () => {
    const result = plan(
      [
        record({ at: 100, op: 'create', path: `${ROOT}/a/b/one.ts`, before: absent(), after: present('1') }),
        record({ at: 101, op: 'create', path: `${ROOT}/a/b/two.ts`, before: absent(), after: present('2') }),
      ],
      { [`${ROOT}/a/b/one.ts`]: file('1'), [`${ROOT}/a/b/two.ts`]: file('2') },
    );
    expect(result.actions.map((action) => `${action.kind}:${action.path}`)).toEqual([
      `delete:${ROOT}/a/b/one.ts`,
      `delete:${ROOT}/a/b/two.ts`,
    ]);

    const writes = plan(
      [
        record({ at: 100, path: `${ROOT}/a/b/one.ts`, before: present('0'), after: present('1') }),
        record({ at: 101, path: `${ROOT}/a/b/two.ts`, before: present('0'), after: present('2') }),
      ],
      {
        [`${ROOT}/a/b/one.ts`]: file('1'),
        [`${ROOT}/a/b/two.ts`]: file('2'),
      },
    );
    expect(writes.actions.map((action) => `${action.kind}:${action.path}`)).toEqual([
      `mkdir:${ROOT}/a`,
      `mkdir:${ROOT}/a/b`,
      `write:${ROOT}/a/b/one.ts`,
      `write:${ROOT}/a/b/two.ts`,
    ]);
  });
});

describe('gaps and fingerprint', () => {
  test('journal gaps are reported, and path scope keeps only its own gap', () => {
    const records = [
      record({ at: 120, path: `${ROOT}/a.ts`, before: present('old'), after: present('new') }),
      record({ at: 120, path: `${ROOT}/b.ts`, before: present('old'), after: present('new') }),
    ];
    const gaps = [
      { at: 150, runId: 'r1', reason: 'opaque-command', detail: 'sed -i x a.ts', path: `${ROOT}/a.ts` },
      { at: 151, runId: 'r1', reason: 'scan-budget', detail: 'too many files' },
    ];
    const current = {
      [`${ROOT}/a.ts`]: file('new'),
      [`${ROOT}/b.ts`]: file('new'),
    };
    const run = plan(records, current, { gaps });
    expect(run.complete).toBe(false);
    expect(run.gaps).toHaveLength(2);

    const onlyA = plan(records, current, { gaps, scope: { runId: 'r1', path: `${ROOT}/a.ts` } });
    expect(onlyA.gaps).toHaveLength(1);
    expect(onlyA.gaps[0]?.path).toBe(`${ROOT}/a.ts`);
  });

  test('the fingerprint changes with current content but not with conflict choices', () => {
    const records = [record({ path: `${ROOT}/a.ts`, before: present('old'), after: present('new') })];
    const first = plan(records, { [`${ROOT}/a.ts`]: file('new') });
    const same = plan(records, { [`${ROOT}/a.ts`]: file('new') }, { choices: { [`${ROOT}/a.ts`]: 'overwrite' } });
    const drifted = plan(records, { [`${ROOT}/a.ts`]: file('mine', 'd:mine') });
    expect(same.fingerprint).toBe(first.fingerprint);
    expect(drifted.fingerprint).not.toBe(first.fingerprint);
  });
});
