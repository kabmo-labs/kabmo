/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The annotate picker quotes the LAST non-notice assistant answer, split on
 * blank lines, and never the user's prompt.
 */

import { describe, expect, test } from 'bun:test';
import { lastAnswerBlocks } from './AnnotateAnswer';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

const row = (id: string, role: ChatMessageData['role'], content: string, extra: Partial<ChatMessageData> = {}): ChatMessageData => ({
  id,
  role,
  content,
  ...extra,
});

describe('lastAnswerBlocks', () => {
  test('reads the newest assistant answer and splits its blocks', () => {
    const blocks = lastAnswerBlocks([
      row('u1', 'user', 'fix it'),
      row('a1', 'ai', 'First\n\nsecond\n\nthird'),
      row('a2', 'ai', ''),
    ]);
    expect(blocks).toEqual(['First', 'second', 'third']);
  });

  test('skips notice rows and user turns', () => {
    expect(lastAnswerBlocks([
      row('u1', 'user', 'only a prompt'),
      row('n1', 'ai', 'notice', { notice: 'background job done' }),
    ])).toEqual([]);
  });
});
