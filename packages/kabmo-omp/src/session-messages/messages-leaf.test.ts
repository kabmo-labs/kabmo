/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * A branched JSONL carries both sides of a tree. `loadSessionMessages` must
 * return the active leaf's path when the child reports one, and keep the old
 * faithful file order when it does not.
 */

import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'fs';
import { join } from 'path';

import { loadSessionMessages } from './messages';

const tempDirs: string[] = [];

async function writeSession(lines: unknown[]): Promise<string> {
  const dir = await fs.promises.mkdtemp('omp-messages-leaf-');
  tempDirs.push(dir);
  const file = join(dir, 'session.jsonl');
  await Bun.write(file, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`);
  return file;
}

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

const at = (second: number) => `2026-12-10T04:00:${String(second).padStart(2, '0')}.000Z`;

const turn = (id: string, parentId: string | null, role: 'user' | 'assistant', text: string, second: number) => ({
  type: 'message',
  id,
  parentId,
  timestamp: at(second),
  message: { role, content: [{ type: 'text', text }] },
});

/** u1 → a1 → (a2 | b1 → b2) */
const branched = [
  turn('u1', null, 'user', 'start', 0),
  turn('a1', 'u1', 'assistant', 'plan', 1),
  turn('a2', 'a1', 'assistant', 'answer A', 2),
  turn('b1', 'a1', 'user', 'branch B', 3),
  turn('b2', 'b1', 'assistant', 'answer B', 4),
];

describe('loadSessionMessages leaf scoping', () => {
  test('file order stays the default when no leaf is supplied', async () => {
    const file = await writeSession(branched);
    expect((await loadSessionMessages(file)).map((message) => message.id))
      .toEqual(['u1', 'a1', 'a2', 'b1', 'b2']);
  });

  test('returns only the root-to-leaf path for a moved leaf', async () => {
    const file = await writeSession(branched);
    expect((await loadSessionMessages(file, { leafId: 'b2' })).map((message) => message.id))
      .toEqual(['u1', 'a1', 'b1', 'b2']);
    expect((await loadSessionMessages(file, { leafId: 'a2' })).map((message) => message.id))
      .toEqual(['u1', 'a1', 'a2']);
  });

  test('an unknown leaf falls back to file order instead of an empty timeline', async () => {
    const file = await writeSession(branched);
    expect((await loadSessionMessages(file, { leafId: 'missing' })).map((message) => message.id))
      .toEqual(['u1', 'a1', 'a2', 'b1', 'b2']);
  });

  test('a null leaf is the empty start of the conversation, not a fallback', async () => {
    // Moving to a root user row rewinds PAST it, so the leaf is null. Returning
    // file order there would resurrect the branch the move just left.
    const file = await writeSession(branched);
    expect(await loadSessionMessages(file, { leafId: null })).toEqual([]);
  });

  test('a reset boundary collapses the transcript to what follows it', async () => {
    const file = await writeSession([
      ...branched,
      { type: 'reset_boundary', id: 'reset', parentId: 'b2', timestamp: at(5) },
      turn('after', 'reset', 'user', 'fresh start', 6),
    ]);
    // Both the file-order read and the live-leaf read start after the marker.
    expect((await loadSessionMessages(file)).map((message) => message.id)).toEqual(['after']);
    expect((await loadSessionMessages(file, { leafId: 'after' })).map((message) => message.id))
      .toEqual(['after']);
  });
});