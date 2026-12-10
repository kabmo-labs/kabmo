/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import type { TodoPhase } from './todo';
import { latestTodoSnapshot, latestTodoSnapshotFromJsonl } from './todo-snapshot';

const phasesA: TodoPhase[] = [{ name: 'Phase A', tasks: [{ content: 'first', status: 'in_progress' }] }];
const phasesB: TodoPhase[] = [{ name: 'Phase B', tasks: [{ content: 'second', status: 'completed' }] }];

function parse(body: string): unknown[] {
  const out: unknown[] = [];
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // A torn line is skipped, exactly like the production lenient parser.
    }
  }
  return out;
}

function message(id: string, parentId: string | null, extra: Record<string, unknown> = {}) {
  return {
    type: 'message',
    id,
    parentId,
    timestamp: '2026-01-01T00:00:00.000Z',
    message: { role: 'assistant', content: [{ type: 'text', text: 'x' }] },
    ...extra,
  };
}

function customCommit(id: string, parentId: string | null, phases: unknown) {
  return {
    type: 'custom',
    customType: 'user_todo_edit',
    id,
    parentId,
    timestamp: '2026-01-01T00:00:00.000Z',
    data: { phases },
  };
}

function body(...entries: unknown[]): string {
  return `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n`;
}

function both(bodyText: string) {
  return {
    streaming: latestTodoSnapshotFromJsonl(bodyText),
    entries: latestTodoSnapshot(parse(bodyText)),
  };
}

describe('latestTodoSnapshotFromJsonl', () => {
  test('matches the entries reader for a snapshot at the start of a long file', () => {
    const entries = [
      customCommit('commit', null, phasesA),
      ...Array.from({ length: 50 }, (_, index) => message(`e${index}`, index === 0 ? 'commit' : `e${index - 1}`)),
    ];
    const result = both(body(...entries));

    expect(result.streaming).not.toBeNull();
    expect(result.streaming).toEqual(result.entries);
    expect(result.streaming?.sourceEntryId).toBe('commit');
  });

  test('reads a toolResult todo snapshot and keeps its op metadata', () => {
    const entries = [
      {
        type: 'message',
        id: 'result',
        parentId: null,
        timestamp: '2026-01-01T00:00:00.000Z',
        message: {
          role: 'toolResult',
          toolName: 'todo',
          details: { op: 'write', storage: 'session', phases: phasesA },
        },
      },
    ];
    const result = both(body(...entries));

    expect(result.streaming).toEqual(result.entries);
    expect(result.streaming).toMatchObject({ source: 'toolResult', op: 'write', storage: 'session' });
  });

  test('a rewound snapshot off the active branch is ignored', () => {
    const entries = [
      message('root', null),
      customCommit('old', 'root', phasesA),
      customCommit('off-branch', 'old', phasesB),
      message('leaf', 'old'),
    ];
    const result = both(body(...entries));

    expect(result.streaming).toEqual(result.entries);
    // The leaf descends from `old`, so phases A is on the branch; the
    // off-branch commit written after it is not reachable from the leaf.
    expect(result.streaming?.phases).toEqual(phasesA);
  });

  test('a view result and a malformed line are skipped', () => {
    const entries = [
      {
        type: 'message',
        id: 'view',
        parentId: null,
        message: { role: 'toolResult', toolName: 'todo', details: { op: 'view', phases: phasesB } },
      },
    ];
    const text = `${body(...entries)}{not json\n`;
    const result = both(text);

    expect(result.streaming).toBeNull();
    expect(result.entries).toBeNull();
  });

  test('the newest committed snapshot on the branch wins', () => {
    const entries = [
      customCommit('first', null, phasesA),
      message('mid', 'first'),
      customCommit('second', 'mid', phasesB),
      message('leaf', 'second'),
    ];
    const result = both(body(...entries));

    expect(result.streaming).toEqual(result.entries);
    expect(result.streaming?.phases).toEqual(phasesB);
  });
});
