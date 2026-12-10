/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The dump formatter: system prompt, tool schema, and every turn's text,
 * thinking and tool output in one plain-text file.
 */

import { describe, expect, test } from 'bun:test';
import { buildDumpText } from './dump-text';

describe('buildDumpText', () => {
  test('writes the four sections and the tool output', () => {
    const text = buildDumpText({
      sessionId: 's1',
      model: 'Model One',
      thinkingLevel: 'high',
      systemPrompt: ['You are a coding agent.'],
      tools: [{ name: 'read', description: 'Read a file', parameters: { type: 'object' } }],
      messages: [
        { id: 'u1', role: 'user', content: 'Fix it' },
        {
          id: 'a1',
          role: 'ai',
          content: 'Done.',
          thinking: { thought: 'Check the parser.' },
          toolCalls: [{ id: 't1', type: 'bash', title: 'Shell', command: 'bun test', output: '2 pass' }],
        },
      ],
    });

    expect(text).toContain('## System prompt');
    expect(text).toContain('You are a coding agent.');
    expect(text).toContain('### read');
    expect(text).toContain('"type": "object"');
    expect(text).toContain('### USER');
    expect(text).toContain('Fix it');
    expect(text).toContain('[thinking]');
    expect(text).toContain('[tool bash] bun test');
    expect(text).toContain('2 pass');
  });

  test('a stopped session states the live halves are unavailable', () => {
    const text = buildDumpText({
      sessionId: 's2',
      systemPrompt: [],
      tools: [],
      messages: [{ id: 'u1', role: 'user', content: 'hi' }],
    });
    expect(text).toContain('(unavailable: the session has no live agent)');
    expect(text).toContain('(none reported)');
  });
});