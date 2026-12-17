/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Prompt-history filtering: every token must match, case-insensitively, and an
 * empty query keeps the newest-first list intact.
 */

import { describe, expect, test } from 'bun:test';
import { searchPromptHistory, searchPromptRecords } from './history-search';
import type { PromptHistoryRecord } from '@/shared/types/prompt-history';

const prompts = [
  'Fix the streaming parser',
  'Add a test for the parser retry',
  'Update the docs',
];

describe('searchPromptHistory', () => {
  test('an empty query keeps every prompt in order', () => {
    expect(searchPromptHistory(prompts, '')).toEqual(prompts);
  });

  test('all tokens must match, case-insensitively', () => {
    expect(searchPromptHistory(prompts, 'PARSER')).toEqual([prompts[0], prompts[1]]);
    expect(searchPromptHistory(prompts, 'parser retry')).toEqual([prompts[1]]);
    expect(searchPromptHistory(prompts, 'parser missing')).toEqual([]);
  });

  test('substring matching, not subsequence noise', () => {
    expect(searchPromptHistory(['why does it fail'], 'why')).toEqual(['why does it fail']);
    expect(searchPromptHistory(['everything works'], 'why')).toEqual([]);
  });

  test('the limit applies after filtering', () => {
    expect(searchPromptHistory(prompts, '', 2)).toEqual(prompts.slice(0, 2));
  });
});

describe('searchPromptRecords', () => {
  const records: PromptHistoryRecord[] = prompts.map((text, index) => ({
    id: index + 1,
    sessionId: 's1',
    text,
    createdAt: 1_700_000_000_000 + index,
    sessionTitle: null,
    workspaceName: null,
  }));

  test('keeps identity and order while filtering by text', () => {
    expect(searchPromptRecords(records, 'parser').map((record) => record.id)).toEqual([1, 2]);
    expect(searchPromptRecords(records, '')).toEqual(records);
  });

  test('applies the limit after filtering', () => {
    expect(searchPromptRecords(records, '', 1)).toHaveLength(1);
  });
});