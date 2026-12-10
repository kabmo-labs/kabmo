/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canonicalPath } from '@kabmo-labs/kabmo-fs/canonical';
import type { HarnessSessionRow } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import { acpRowsFor } from './acp-rows.server';

const roots: string[] = [];

function makeRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-acp-rows-'));
  roots.push(dir);
  return dir;
}

function row(id: string, cwd: string): HarnessSessionRow {
  return {
    sessionId: id,
    harness: 'opencode',
    agentSessionId: `agent-${id}`,
    cwd,
    origin: 'imported',
    accountId: 'root',
    title: `Chat ${id}`,
    createdAt: 1_760_000_000_000,
    updatedAt: 1_760_000_000_000,
  };
}

afterAll(() => {
  while (roots.length > 0) fs.rmSync(roots.pop() as string, { recursive: true, force: true });
});

describe('acpRowsFor caches', () => {
  test('one shared canonical-root cache serves every folder', async () => {
    const root = makeRoot();

    const rootKey = await canonicalPath(root);
    const sessions = [row('1', root), row('2', root), row('3', root)];
    const resolvedRoots = new Map<string, string>();
    const canonicalRoots = new Map<string, string>();

    const first = await acpRowsFor(sessions, rootKey, 1, new Set(), resolvedRoots, canonicalRoots);
    expect(first.map((entry) => entry.id)).toEqual(['1', '2', '3']);
    expect(resolvedRoots.size).toBe(1);
    expect(canonicalRoots.size).toBe(1);

    // A second folder reuses both maps: same sizes, still every row.
    const second = await acpRowsFor(sessions, rootKey, 2, new Set(), resolvedRoots, canonicalRoots);
    expect(second).toHaveLength(3);
    expect(resolvedRoots.size).toBe(1);
    expect(canonicalRoots.size).toBe(1);
  });

  test('a row outside the folder key is not returned', async () => {
    const inside = makeRoot();
    const outside = makeRoot();
    const sessions = [row('inside', inside), row('outside', outside)];

    const rows = await acpRowsFor(sessions, await canonicalPath(inside), 1, new Set());
    expect(rows.map((entry) => entry.id)).toEqual(['inside']);
  });
});
