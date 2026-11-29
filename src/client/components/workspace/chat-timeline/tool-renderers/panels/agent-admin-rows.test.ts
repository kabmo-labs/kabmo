/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The agent-control card's normalizer, pinned against the exact arguments
 * measured on `agy acp` 1.5.3.
 *
 * These calls arrive with no result payload, so the arguments ARE the card.
 * A field the panel invents would be a lie about what the agent asked for, and
 * the "no result" note is the only honest way to say the adapter sent none.
 */

import { describe, expect, test } from 'bun:test';
import { agentAdminView } from './agent-admin-rows';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

function tool(partial: Partial<ToolCallData> & Pick<ToolCallData, 'name'>): ToolCallData {
  return {
    id: 'a1',
    type: 'other',
    title: `Run ${partial.name}`,
    status: 'success',
    ...partial,
  } as ToolCallData;
}

describe('agentAdminView', () => {
  test('manage_task names its action and target', () => {
    const view = agentAdminView(tool({
      name: 'manage_task',
      input: { Action: 'kill', TaskId: '8b46…/task-23' },
    }));
    expect(view.title).toBe('Background task');
    expect(view.action).toBe('kill');
    expect(view.fields).toEqual([{ label: 'Task id', value: '8b46…/task-23', mono: true }]);
    expect(view.note).toBe('The agent did not report a result for this call.');
  });

  test('define_subagent renders the definition as block fields', () => {
    const view = agentAdminView(tool({
      name: 'define_subagent',
      input: { Name: 'probe_helper', Description: 'A helper.', SystemPrompt: 'Reply concisely.' },
    }));
    expect(view.title).toBe('Subagent definition');
    expect(view.fields.map((field) => [field.label, field.block])).toEqual([
      ['Name', undefined],
      ['Description', true],
      ['System prompt', true],
    ]);
  });

  test('send_message shows the recipient as an id and the message as a block', () => {
    const view = agentAdminView(tool({
      name: 'send_message',
      input: { Message: 'Acknowledged.', Recipient: '39709143-bd9d' },
    }));
    expect(view.fields[0]).toEqual({ label: 'Recipient', value: '39709143-bd9d', mono: true });
    expect(view.fields[1]).toEqual({ label: 'Message', value: 'Acknowledged.', block: true });
  });

  test('schedule turns the raw seconds into a readable duration', () => {
    const view = agentAdminView(tool({
      name: 'schedule',
      input: { DurationSeconds: 60, Prompt: 'Remind me.' },
    }));
    expect(view.fields[0]).toEqual({ label: 'Duration', value: '60 seconds' });
    expect(view.fields[1]).toEqual({ label: 'Prompt', value: 'Remind me.', block: true });
  });

  test('ask_question draws its questions read-only and names the answer channel', () => {
    const view = agentAdminView(tool({
      name: 'ask_question',
      status: 'running',
      input: { questions: [{ question: 'Probe question?', options: ['A', 'B'] }] },
    }));
    expect(view.questions).toEqual([{ question: 'Probe question?', options: ['A', 'B'] }]);
    expect(view.note).toBe('The agent waits for your next message as the answer.');
  });

  test('opencode’s `question` spelling draws the same read-only questions', () => {
    const view = agentAdminView(tool({
      name: 'question',
      status: 'running',
      input: {
        questions: [{
          header: 'Heavy tool tests',
          question: 'Lanjut tes yang mana?',
          multiple: true,
          options: [{ label: 'Image generation', description: 'Generate one test image' }, { label: 'Selesai' }],
        }],
      },
    }));
    expect(view.title).toBe('Question');
    expect(view.questions).toEqual([{ question: 'Lanjut tes yang mana?', options: ['Image generation', 'Selesai'] }]);
    expect(view.note).toBe('The agent waits for your next message as the answer.');
  });

  test('a settled ask makes no claim about the answer', () => {
    // The next user message is the answer channel, so the card cannot know
    // whether one arrived; it must not assert that the question went unanswered.
    const view = agentAdminView(tool({
      name: 'ask_question',
      input: { questions: [{ question: 'Probe question?', options: [] }] },
    }));
    expect(view.note).toBeUndefined();
  });

  test('an unknown argument is printed under its own humanized key', () => {
    const view = agentAdminView(tool({ name: 'send_message', input: { SomeOtherField: { a: 1 } } }));
    expect(view.fields).toEqual([{ label: 'Some Other Field', value: '{\n  "a": 1\n}' }]);
  });

  test('a call with no arguments still renders', () => {
    const view = agentAdminView(tool({ name: 'manage_subagents' }));
    expect(view).toMatchObject({ title: 'Subagent', questions: [], fields: [] });
  });
});
