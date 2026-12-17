/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Prompt-history search: every whitespace-separated token must appear in the
 * prompt, case-insensitively. Deliberately substring matching rather than
 * fuzzy: a history row is a whole sentence, and subsequence matching over
 * sentences answers with noise ("why" hits "everything").
 */

import type { PromptHistoryRecord } from '@/shared/types/prompt-history';

function matchingTokens(text: string, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = text.toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

export function searchPromptHistory(prompts: readonly string[], query: string, limit = 200): string[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return prompts.filter((prompt) => matchingTokens(prompt, tokens)).slice(0, limit);
}

/** The same token filter over history records, preserving identity and order. */
export function searchPromptRecords(
  records: readonly PromptHistoryRecord[],
  query: string,
  limit = 200,
): PromptHistoryRecord[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return records.filter((record) => matchingTokens(record.text, tokens)).slice(0, limit);
}