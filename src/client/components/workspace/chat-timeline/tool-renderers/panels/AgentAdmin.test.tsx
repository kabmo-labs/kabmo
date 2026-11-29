/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The agent-control card, mounted with the arguments measured on `agy acp`
 * 1.5.3. The helper's own suite pins the normalization; this one proves the
 * card actually paints it (the body is the only surface these calls have).
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { AgentAdmin } from '@/client/components/workspace/chat-timeline/tool-renderers/panels/AgentAdmin';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

let container: HTMLElement;

beforeAll(() => installDomGlobals(new Window()));
afterAll(() => restoreDomGlobals());
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});
afterEach(() => {
  render(null, container);
  container.remove();
});

function paint(tool: ToolCallData): string {
  act(() => { render(h(AgentAdmin, { tool }), container); });
  return container.textContent ?? '';
}

function agentTool(partial: Partial<ToolCallData> & Pick<ToolCallData, 'name'>): ToolCallData {
  return { id: 'a1', type: 'other', title: `Run ${partial.name}`, status: 'success', ...partial } as ToolCallData;
}

describe('AgentAdmin panel', () => {
  test('draws a background-task call and says the result is missing', () => {
    const text = paint(agentTool({
      name: 'manage_task',
      input: { Action: 'kill', TaskId: '8b46…/task-23' },
    }));
    expect(text).toContain('Background task');
    expect(text).toContain('kill');
    expect(text).toContain('Task id');
    expect(text).toContain('8b46…/task-23');
    expect(text).toContain('did not report a result');
  });

  test('draws a question read-only with its options and answer channel', () => {
    const text = paint(agentTool({
      name: 'ask_question',
      status: 'running',
      input: { questions: [{ question: 'Probe question?', options: ['A', 'B'] }] },
    }));
    expect(text).toContain('Question');
    expect(text).toContain('Probe question?');
    expect(text).toContain('A');
    expect(text).toContain('B');
    expect(text).toContain('next message as the answer');
  });
});
