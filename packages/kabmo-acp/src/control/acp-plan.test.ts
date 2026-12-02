/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { AcpPlanTracker } from './acp-plan';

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
    })).toBe(false);
    expect(tracker.entries).toEqual([{ content: 'Keep me', status: 'pending' }]);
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

  test('an unknown variant changes nothing', () => {
    const tracker = new AcpPlanTracker();
    expect(tracker.apply({ sessionUpdate: 'usage_update', used: 1 })).toBe(false);
    expect(tracker.entries).toEqual([]);
  });
});
