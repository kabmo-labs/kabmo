/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The `/copy` picker's rows: bodies, thinking blocks and tool command/output
 * pairs, newest first, with an empty block contributing nothing.
 */

import { describe, expect, test } from 'bun:test';
import { buildCopyItems } from './CopyPicker';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

const base = (id: string, content: string): ChatMessageData => ({ id, role: 'ai', content });

describe('buildCopyItems', () => {
  test('collects prompt, answer, thinking and tool blocks newest-first', () => {
    const messages: ChatMessageData[] = [
      { ...base('u1', 'why does it fail'), role: 'user' },
      {
        ...base('a1', 'Because the token is empty.'),
        thinking: { thought: 'Look at the token first.' },
        toolCalls: [
          {
            id: 't1',
            type: 'bash',
            title: 'Shell',
            command: 'rg token src',
            output: 'src/a.ts: token is empty',
          },
        ],
      },
    ];

    const items = buildCopyItems(messages);
    expect(items.map((item) => item.kind)).toEqual([
      'answer',
      'thinking',
      'bash · command',
      'bash · output',
      'prompt',
    ]);
    expect(items[0].text).toContain('token is empty');
  });

  test('empty bodies and empty tool output contribute no row', () => {
    const items = buildCopyItems([
      base('a1', '   '),
      { ...base('a2', ''), toolCalls: [{ id: 't1', type: 'bash', title: 'Shell', command: 'true', output: '' }] },
    ]);
    expect(items.map((item) => item.kind)).toEqual(['bash · command']);
  });
});