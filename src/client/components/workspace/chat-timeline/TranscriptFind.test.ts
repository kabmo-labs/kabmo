/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Find scans every text-bearing field of a loaded row and reports one match
 * per field, with the message id the scroll target needs.
 */

import { describe, expect, test } from 'bun:test';
import { buildMatches } from './TranscriptFind';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

const row = (id: string, content: string, extra: Partial<ChatMessageData> = {}): ChatMessageData => ({
  id,
  role: 'ai',
  content,
  ...extra,
});

describe('buildMatches', () => {
  test('one match per text-bearing field, in message order', () => {
    const messages = [
      row('u1', 'why does the parser fail', { role: 'user' }),
      row('a1', 'Because the parser token is empty.', {
        thinking: { thought: 'The parser drops the first token.' },
        toolCalls: [{ id: 't1', type: 'bash', title: 'Shell', command: 'rg parser src', output: 'parser.ts: drop(token)' }],
      }),
    ];
    const matches = buildMatches(messages, 'parser');
    expect(matches.map((match) => match.kind)).toEqual([
      'prompt',
      'answer',
      'thinking',
      'bash · command',
      'bash · output',
    ]);
    expect(matches.map((match) => match.messageId)).toEqual(['u1', 'a1', 'a1', 'a1', 'a1']);
  });

  test('an empty query matches nothing', () => {
    expect(buildMatches([row('a1', 'text')], '   ')).toEqual([]);
  });
});
