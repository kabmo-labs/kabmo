/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * ACP `plan` entries as the Todos panel reads them.
 *
 * The panel has one payload shape for both transports; an entry it cannot
 * classify is pending, never dropped or invented as done.
 */

import { describe, expect, test } from 'bun:test';
import { buildAcpTodos } from '@kabmo-labs/kabmo-acp/control/acp-todos.server';

describe('buildAcpTodos', () => {
  test('maps content and status into one phase with a real roll-up', () => {
    const state = buildAcpTodos([
      { content: 'Read the loader', status: 'completed' },
      { content: 'Extract the parser', status: 'in_progress' },
      { content: 'Run the suite', status: 'pending' },
    ]);
    expect(state.snapshot?.phases).toEqual([{
      name: 'Plan',
      tasks: [
        { content: 'Read the loader', status: 'completed' },
        { content: 'Extract the parser', status: 'in_progress' },
        { content: 'Run the suite', status: 'pending' },
      ],
    }]);
    expect(state.progress).toMatchObject({ total: 3, completed: 1, inProgress: 1, pending: 1 });
  });

  test('an empty or malformed plan is no snapshot, not an empty phase', () => {
    expect(buildAcpTodos([]).snapshot).toBeNull();
    expect(buildAcpTodos([{ status: 'completed' }, null, 7]).snapshot).toBeNull();
  });

  test('an unknown status reads pending rather than completed', () => {
    const state = buildAcpTodos([{ content: 'Do it', status: 'weird' }]);
    expect(state.snapshot?.phases[0]?.tasks[0]?.status).toBe('pending');
  });

  test('done and a title-only entry are classified, not dropped', () => {
    const state = buildAcpTodos([
      { content: 'Finished', status: 'done' },
      { title: 'From a title field', status: 'pending' },
    ]);
    expect(state.snapshot?.phases[0]?.tasks).toEqual([
      { content: 'Finished', status: 'completed' },
      { content: 'From a title field', status: 'pending' },
    ]);
  });

  test('grok cancelled meta counts as abandoned, not completed', () => {
    const state = buildAcpTodos([
      { content: 'Dropped', status: 'completed', _meta: { cancelled: true } },
      { content: 'Done', status: 'completed' },
    ]);
    expect(state.snapshot?.phases[0]?.tasks).toEqual([
      { content: 'Dropped', status: 'abandoned' },
      { content: 'Done', status: 'completed' },
    ]);
    expect(state.progress).toMatchObject({ total: 2, completed: 1, abandoned: 1, closed: 2 });
  });
});
