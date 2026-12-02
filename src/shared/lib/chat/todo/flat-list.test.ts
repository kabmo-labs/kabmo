/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { parseFlatTodoList } from './flat-list';

describe('parseFlatTodoList', () => {
  test('reads opencode todos with content and cancels as abandoned', () => {
    const groups = parseFlatTodoList({
      todos: [
        { content: 'Read auth', status: 'completed' },
        { content: 'Patch guard', status: 'in_progress' },
        { content: 'Drop probe', status: 'cancelled' },
      ],
    });
    expect(groups).toEqual([{
      name: 'Tasks',
      tasks: [
        { content: 'Read auth', status: 'completed' },
        { content: 'Patch guard', status: 'in_progress' },
        { content: 'Drop probe', status: 'abandoned' },
      ],
    }]);
  });

  test('reads kimi SetTodoList entries by title and done as completed', () => {
    const groups = parseFlatTodoList({
      todos: [
        { title: 'Read auth', status: 'done' },
        { title: 'Patch guard', status: 'in_progress' },
      ],
    });
    expect(groups?.[0]?.tasks).toEqual([
      { content: 'Read auth', status: 'completed' },
      { content: 'Patch guard', status: 'in_progress' },
    ]);
  });

  test('reads antigravity update_steps by title', () => {
    const groups = parseFlatTodoList({
      steps: [
        { title: 'Verify account', status: 'done' },
        { title: 'Research strategy', status: 'pending' },
      ],
    });
    expect(groups?.[0]?.tasks.map((task) => [task.content, task.status])).toEqual([
      ['Verify account', 'completed'],
      ['Research strategy', 'pending'],
    ]);
  });

  test('reads codex update_plan by step', () => {
    const groups = parseFlatTodoList({
      plan: [
        { step: 'Locate the guard', status: 'completed' },
        { step: 'Patch the guard', status: 'pending' },
      ],
    });
    expect(groups?.[0]?.tasks.map((task) => task.content)).toEqual([
      'Locate the guard',
      'Patch the guard',
    ]);
  });

  test('reads the Gemini write_todos description spelling', () => {
    const groups = parseFlatTodoList({ todos: [{ description: 'Write docs', status: 'pending' }] });
    expect(groups?.[0]?.tasks).toEqual([{ content: 'Write docs', status: 'pending' }]);
  });

  test('an empty first slot wins and is not replaced by a stale sibling', () => {
    expect(parseFlatTodoList({ todos: [], plan: [{ step: 'stale', status: 'pending' }] })).toBeUndefined();
  });

  test('a non-object argument carries no list', () => {
    expect(parseFlatTodoList(undefined)).toBeUndefined();
    expect(parseFlatTodoList('todos')).toBeUndefined();
    expect(parseFlatTodoList([])).toBeUndefined();
  });
});
