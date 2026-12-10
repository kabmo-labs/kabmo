/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * `/open` scans the loaded transcript newest-first for the last URL, including
 * notice rows, and drops sentence punctuation from the link.
 */

import { describe, expect, test } from 'bun:test';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { findLastLink } from './open-last-link';

const row = (id: string, content: string, extra: Partial<ChatMessageData> = {}): ChatMessageData => ({
  id,
  role: 'ai',
  content,
  ...extra,
});

describe('findLastLink', () => {
  test('returns the newest URL in the conversation', () => {
    const messages = [
      row('a', 'See https://old.example/docs'),
      row('b', 'The answer is at https://new.example/page.'),
    ];
    expect(findLastLink(messages)).toBe('https://new.example/page');
  });

  test('reads notice rows and ignores prose without a link', () => {
    const messages = [
      row('a', 'https://first.example/x'),
      row('n', '', { notice: 'Job done: https://jobs.example/run/1' }),
      row('b', 'no link here'),
    ];
    expect(findLastLink(messages)).toBe('https://jobs.example/run/1');
  });

  test('no link answers null instead of an empty string', () => {
    expect(findLastLink([row('a', 'nothing')])).toBeNull();
  });
});