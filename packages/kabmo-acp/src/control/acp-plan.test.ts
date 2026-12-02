/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { AcpPlanTracker, buildAcpPlanState } from './acp-plan';

describe('AcpPlanTracker', () => {
  test('a v1 plan is the list the panel reads', () => {
    const tracker = new AcpPlanTracker();
    expect(tracker.apply({
      sessionUpdate: 'plan',
      entries: [{ content: 'Read', status: 'pending' }],
    })).toBe(true);
    expect(tracker.entries).toEqual([{ content: 'Read', status: 'pending' }]);
  });

  test('a subagent checklist does not replace the parent list', () => {
    const tracker = new AcpPlanTracker();
    tracker.apply({ sessionUpdate: 'plan_update', plan: { type: 'items', planId: 'plan', entries: [{ content: 'Parent', status: 'in_progress' }] } });
    expect(tracker.apply({
      sessionUpdate: 'plan_update',
      plan: { type: 'items', planId: 'plan:toolu_1', entries: [{ content: 'Child', status: 'pending' }] },
    })).toBe(false);
    expect(tracker.entries).toEqual([{ content: 'Parent', status: 'in_progress' }]);
  });

  test('a markdown plan is content, not a task list, and does not clear one', () => {
    const tracker = new AcpPlanTracker();
    tracker.apply({ sessionUpdate: 'plan_update', plan: { type: 'items', planId: 'plan', entries: [{ content: 'Keep me', status: 'pending' }] } });
    expect(tracker.apply({
      sessionUpdate: 'plan_update',
      plan: { type: 'markdown', planId: 'plan-mode', content: 'A plan document' },
    })).toBe(true);
    expect(tracker.entries).toEqual([{ content: 'Keep me', status: 'pending' }]);
    expect(tracker.documents[0]?.content).toBe('A plan document');
  });

  test('plan_removed clears only its own plan and falls back to another', () => {
    const tracker = new AcpPlanTracker();
    tracker.apply({ sessionUpdate: 'plan_update', plan: { type: 'items', planId: 'plan', entries: [{ content: 'Main', status: 'pending' }] } });
    tracker.apply({ sessionUpdate: 'plan_update', plan: { type: 'items', planId: 'codex-structured-plan', entries: [{ content: 'Codex', status: 'pending' }] } });
    expect(tracker.apply({ sessionUpdate: 'plan_removed', planId: 'plan' })).toBe(true);
    expect(tracker.entries).toEqual([{ content: 'Codex', status: 'pending' }]);
  });

  test('an empty items plan clears the list deliberately', () => {
    const tracker = new AcpPlanTracker();
    tracker.apply({ sessionUpdate: 'plan', entries: [{ content: 'Old', status: 'pending' }] });
    expect(tracker.apply({ sessionUpdate: 'plan', entries: [] })).toBe(true);
    expect(tracker.entries).toEqual([]);
  });

  test('cursor update_todos replaces, then merges by id', () => {
    const tracker = new AcpPlanTracker();
    expect(tracker.applyCursorUpdate({
      todos: [
        { id: 'a', content: 'Read auth', status: 'in_progress' },
        { id: 'b', content: 'Patch guard', status: 'pending' },
      ],
      merge: false,
    })).toBe(true);
    expect(tracker.entries).toEqual([
      { content: 'Read auth', status: 'in_progress' },
      { content: 'Patch guard', status: 'pending' },
    ]);

    tracker.applyCursorUpdate({
      todos: [
        { id: 'a', content: 'Read auth', status: 'completed' },
        { id: 'c', content: 'Run tests', status: 'pending' },
      ],
      merge: true,
    });
    expect(tracker.entries).toEqual([
      { content: 'Read auth', status: 'completed' },
      { content: 'Patch guard', status: 'pending' },
      { content: 'Run tests', status: 'pending' },
    ]);
  });

  test('a tool-only adapter feeds the panel from the call arguments', () => {
    const tracker = new AcpPlanTracker();
    expect(tracker.applyToolCall({
      sessionUpdate: 'tool_call',
      toolCallId: 'a1',
      name: 'update_steps',
      status: 'in_progress',
      rawInput: {
        steps: [
          { title: 'Verify account', status: 'done' },
          { title: 'Research strategy', status: 'in_progress' },
          { title: 'Implement bot', status: 'pending' },
        ],
      },
    })).toBe(true);
    expect(tracker.entries).toEqual([
      { content: 'Verify account', status: 'completed' },
      { content: 'Research strategy', status: 'in_progress' },
      { content: 'Implement bot', status: 'pending' },
    ]);
  });

  test('a todo tool without rawInput still feeds the panel from its content', () => {
    const tracker = new AcpPlanTracker();
    const todos = { todos: [{ title: 'Read auth', status: 'done' }, { title: 'Patch guard', status: 'pending' }] };
    tracker.applyToolCall({
      sessionUpdate: 'tool_call',
      toolCallId: 'k1',
      name: 'SetTodoList',
      content: [{ type: 'content', content: { type: 'text', text: JSON.stringify(todos) } }],
    });
    expect(tracker.entries).toEqual([
      { content: 'Read auth', status: 'completed' },
      { content: 'Patch guard', status: 'pending' },
    ]);
  });

  test('a status-only todo update does not clear the list', () => {
    const tracker = new AcpPlanTracker();
    tracker.applyToolCall({
      sessionUpdate: 'tool_call',
      toolCallId: 'd1',
      name: 'todowrite',
      rawInput: { todos: [{ content: 'Read', status: 'in_progress' }] },
    });
    expect(tracker.applyToolCall({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'd1',
      status: 'completed',
    })).toBe(false);
    expect(tracker.entries).toEqual([{ content: 'Read', status: 'in_progress' }]);
  });

  test('a non-todo tool never writes the panel', () => {
    const tracker = new AcpPlanTracker();
    expect(tracker.applyToolCall({
      sessionUpdate: 'tool_call',
      toolCallId: 'r1',
      name: 'read',
      rawInput: { path: '/tmp/a.ts' },
    })).toBe(false);
    expect(tracker.entries).toEqual([]);
  });

  test('a markdown plan feeds the Plan panel without touching the task list', () => {
    const tracker = new AcpPlanTracker();
    tracker.apply({ sessionUpdate: 'plan', entries: [{ content: 'Task', status: 'pending' }] });
    expect(tracker.apply({
      sessionUpdate: 'plan_update',
      plan: { type: 'markdown', planId: 'plan-mode', content: '# Ship it\n\n- verify\n- merge' },
    })).toBe(true);

    expect(tracker.entries).toEqual([{ content: 'Task', status: 'pending' }]);
    expect(tracker.documents[0]).toMatchObject({ planId: 'plan-mode' });

    const state = buildAcpPlanState(tracker.documents);
    expect(state.files).toMatchObject([{
      path: 'acp://plan-mode',
      title: 'Ship it',
      modifiedAt: tracker.documents[0]?.updatedAt,
    }]);
    expect(state.files[0]?.bytes).toBe(new TextEncoder().encode('# Ship it\n\n- verify\n- merge').length);
    expect(state.current).toBe('acp://plan-mode');
    expect(state.content).toContain('# Ship it');
    expect(state.truncated).toBe(false);
  });

  test('an empty markdown delta keeps the last document', () => {
    const tracker = new AcpPlanTracker();
    tracker.apply({
      sessionUpdate: 'plan_update',
      plan: { type: 'markdown', planId: 'plan-mode', content: '# Keep me' },
    });
    expect(tracker.apply({
      sessionUpdate: 'plan_update',
      plan: { type: 'markdown', planId: 'plan-mode', content: '' },
    })).toBe(false);
    expect(tracker.documents[0]?.content).toBe('# Keep me');
  });

  test('plan_removed drops the markdown document too', () => {
    const tracker = new AcpPlanTracker();
    tracker.apply({
      sessionUpdate: 'plan_update',
      plan: { type: 'markdown', planId: 'plan-mode', content: '# Drop me' },
    });
    expect(tracker.apply({ sessionUpdate: 'plan_removed', planId: 'plan-mode' })).toBe(true);
    expect(tracker.documents).toEqual([]);
  });

  test('an unknown variant changes nothing', () => {
    const tracker = new AcpPlanTracker();
    expect(tracker.apply({ sessionUpdate: 'usage_update', used: 1 })).toBe(false);
    expect(tracker.entries).toEqual([]);
  });
});
