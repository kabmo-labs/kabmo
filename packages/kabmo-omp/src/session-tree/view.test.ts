/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The tree the session-tree overlay draws: one flat pre-order list, the
 * root→leaf path, labels, and the file-order fallback when no live leaf is
 * known.
 */

import { describe, expect, test } from 'bun:test';

import { leafFromRecords, sessionTreeFromFileText, sessionTreeFromRecords } from './view';

const at = (second: number) => `2026-12-10T03:00:${String(second).padStart(2, '0')}.000Z`;

const message = (id: string, parentId: string | null, role: string, text: string, second: number) => ({
  type: 'message',
  id,
  parentId,
  timestamp: at(second),
  message: { role, content: [{ type: 'text', text }] },
});

const label = (id: string, targetId: string, text: string | undefined, second: number) => ({
  type: 'label',
  id,
  parentId: 'b2',
  timestamp: at(second),
  targetId,
  label: text,
});

/** root u1 → a1 → (u2 → a2 | b1 → b2) */
const branched = [
  message('u1', null, 'user', 'start', 0),
  message('a1', 'u1', 'assistant', 'plan', 1),
  message('u2', 'a1', 'user', 'try A', 2),
  message('a2', 'u2', 'assistant', 'A result', 3),
  message('b1', 'a1', 'user', 'try B', 4),
  message('b2', 'b1', 'assistant', 'B result', 5),
  label('l1', 'u2', 'milestone', 6),
];

describe('sessionTreeFromRecords', () => {
  test('flattens depth-first and marks the selected leaf path', () => {
    const view = sessionTreeFromRecords(branched, 'a2');
    expect(view.leafId).toBe('a2');
    expect(view.rows.map((row) => row.id)).toEqual(['u1', 'a1', 'u2', 'a2', 'b1', 'b2', 'l1']);
    expect(view.rows.map((row) => row.depth)).toEqual([0, 1, 2, 3, 2, 3, 4]);
    expect(view.rows.filter((row) => row.onPath).map((row) => row.id)).toEqual(['u1', 'a1', 'u2', 'a2']);
  });

  test('a leaf on the other branch moves the active path', () => {
    const view = sessionTreeFromRecords(branched, 'b2');
    expect(view.rows.filter((row) => row.onPath).map((row) => row.id)).toEqual(['u1', 'a1', 'b1', 'b2']);
  });

  test('resolves labels from append-only label entries', () => {
    const view = sessionTreeFromRecords(branched, 'a2');
    expect(view.rows.find((row) => row.id === 'u2')?.label).toBe('milestone');
    // A later empty label clears the earlier one.
    const cleared = sessionTreeFromRecords([...branched, label('l2', 'u2', undefined, 7)], 'a2');
    expect(cleared.rows.find((row) => row.id === 'u2')?.label).toBeUndefined();
  });

  test('an empty leaf resolves from the last entry that recorded one', () => {
    expect(leafFromRecords(branched)).toBe('l1');
    expect(leafFromRecords([...branched, { type: 'model_change', id: 'm1', parentId: 'a1', activeLeafId: 'a1' }]))
      .toBe('a1');
  });

  test('keeps a tool-only assistant entry searchable by its tool name', () => {
    const view = sessionTreeFromRecords([
      {
        type: 'message',
        id: 't1',
        parentId: null,
        timestamp: at(0),
        message: { role: 'assistant', content: [{ type: 'toolCall', id: 'c1', name: 'bash' }] },
      },
    ]);
    expect(view.rows[0].text).toBe('[bash]');
  });

  test('skips the file header, which is a session id rather than a node', () => {
    const view = sessionTreeFromRecords([
      { type: 'session', id: 'session-id', parentId: null, timestamp: at(0) },
      message('u1', null, 'user', 'start', 1),
    ]);
    expect(view.rows.map((row) => row.id)).toEqual(['u1']);
  });

  test('parses a file body without a child', () => {
    const body = `${branched.map((line) => JSON.stringify(line)).join('\n')}\n`;
    const view = sessionTreeFromFileText(body, 'u2');
    expect(view.rows.map((row) => row.id)).toEqual(['u1', 'a1', 'u2', 'a2', 'b1', 'b2', 'l1']);
  });
});
