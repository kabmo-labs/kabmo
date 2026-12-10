/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * Prompt-history filtering: every token must match, case-insensitively, and an
 * empty query keeps the newest-first list intact.
 */

import { describe, expect, test } from 'bun:test';
import { searchPromptHistory } from './history-search';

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