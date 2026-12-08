/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The find query's regex source, and the `wholeWord` edge rule.
 *
 * The rule exists because `\b` cannot fire next to a quote: `\b"hello\b` never
 * matches `say "hello"`, since a boundary needs a word character on one side.
 * ripgrep (`-w`) asserts the edge only where the pattern is a word character,
 * and the Search panel's rows come from ripgrep — so the editor and the Replace
 * route have to compile the query the same way or they answer "no matches" for
 * hits the panel just showed.
 */

import { describe, expect, test } from 'bun:test';

import { escapeFindQuery, findPatternSource } from '@/shared/lib/code/editor/find-pattern';

const LITERAL = { isRegex: false, wholeWord: true } as const;

/** Does `query` match anywhere in `text` under the whole-word source? */
function matches(text: string, query: string, options: { isRegex: boolean; wholeWord: boolean } = LITERAL): boolean {
  return new RegExp(findPatternSource(query, options), 'gm').test(text);
}

describe('escapeFindQuery', () => {
  test('escapes every regex metacharacter and leaves other characters alone', () => {
    expect(new RegExp(escapeFindQuery('a.c')).test('a.c')).toBe(true);
    expect(new RegExp(escapeFindQuery('a.c')).test('abc')).toBe(false);
    expect(escapeFindQuery('"it\'s"')).toBe('"it\'s"');
  });
});

describe('findPatternSource whole-word edges', () => {
  test('a quoted query matches the quoted text', () => {
    expect(matches('const a = "hello world";', '"hello world"')).toBe(true);
    expect(matches(`say "it's" twice`, `"it's"`)).toBe(true);
  });

  test('a leading non-word character skips only that edge', () => {
    // No leading boundary to satisfy; the trailing `o` still ends a word.
    expect(matches('say "hello there"', '"hello')).toBe(true);
    expect(matches('"hello', '"hello')).toBe(true);
    expect(matches('"helloworld', '"hello')).toBe(false);
  });

  test('a trailing non-word character skips only that edge', () => {
    expect(matches('he said hello"', 'hello"')).toBe(true);
    expect(matches('xhello"', 'hello"')).toBe(false);
  });

  test('word edges are still enforced when both ends are word characters', () => {
    expect(matches('cat category', 'cat')).toBe(true);
    expect(matches('category', 'cat')).toBe(false);
  });

  test('a query with no word character has no boundary to assert', () => {
    // ripgrep's -w cannot assert a boundary on either side; it matches the run.
    expect(matches('a -- b', '--')).toBe(true);
    expect(matches(`x'"y`, `'"`)).toBe(true);
  });

  test('the alternation stays inside the group the edges wrap', () => {
    const source = findPatternSource('foo|bar', { isRegex: true, wholeWord: true });
    expect(source).toBe('\\b(?:foo|bar)\\b');
    expect(matches('barbaz bar', 'foo|bar', { isRegex: true, wholeWord: true })).toBe(true);
    expect(matches('barbaz', 'foo|bar', { isRegex: true, wholeWord: true })).toBe(false);
  });

  test('wholeWord off returns the plain source', () => {
    expect(findPatternSource('"hello', { isRegex: false, wholeWord: false })).toBe('"hello');
  });
});
