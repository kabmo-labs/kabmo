/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The regex SOURCE a find query compiles to, including how `wholeWord` is
 * spelled.
 *
 * A `\b` assertion needs a word character on one side, so `\b"hello\b` can
 * never match `say "hello"` — the boundary before the quote sits between two
 * non-word characters. ripgrep only adds the boundary on an edge whose
 * character is a word character, which is why its search for `"floating`
 * returns the quoted token. A matcher that wraps unconditionally therefore
 * answers "No results" for a query the Search panel's rows report as found, and
 * the panel hands that same query to the editor when a row is opened.
 *
 * The rule lives here once because two surfaces compile the same query: the
 * editor's find scan (`buildFindRegex`) and the Search panel's Replace route
 * (`/api/fs/replace`). A second copy is how the panel came to find hits that
 * the editor and the replace path could not match.
 *
 * Word bytes are ASCII alphanumerics and `_`, matching both ripgrep's `-w` and
 * JavaScript's `\b` (which stays ASCII even under the `u` flag).
 */

const WORD_BYTE = /[A-Za-z0-9_]/;
const REGEX_META = /[.*+?^${}()|[\]\\]/g;

export interface FindPatternOptions {
  /** The query is already a regex, so it is not escaped. */
  isRegex: boolean;
  /** Assert ripgrep-style word edges around the pattern. */
  wholeWord: boolean;
}

/** A literal query escaped so every metacharacter matches itself. */
export function escapeFindQuery(query: string): string {
  return query.replace(REGEX_META, '\\$&');
}

/**
 * The regex source for `query`. Whole-word wraps the pattern in a
 * non-capturing group so an alternation (`foo|bar`) keeps its own precedence,
 * and adds a `\b` only on an edge that is a word character.
 */
export function findPatternSource(query: string, options: FindPatternOptions): string {
  const source = options.isRegex ? query : escapeFindQuery(query);
  if (!options.wholeWord || !source) return source;
  const lead = WORD_BYTE.test(source[0]) ? '\\b' : '';
  const trail = WORD_BYTE.test(source[source.length - 1]) ? '\\b' : '';
  return `${lead}(?:${source})${trail}`;
}
