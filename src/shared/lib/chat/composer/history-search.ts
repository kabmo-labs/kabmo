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

export function searchPromptHistory(prompts: readonly string[], query: string, limit = 200): string[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = tokens.length === 0
    ? prompts
    : prompts.filter((prompt) => {
      const haystack = prompt.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  return matches.slice(0, limit);
}