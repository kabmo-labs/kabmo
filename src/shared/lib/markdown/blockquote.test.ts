/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `>` blockquotes in agent output.
 *
 * The pre-parse escape step neutralizes the source's own HTML by escaping `<`.
 * It used to escape `>` too, which is not needed to stop a tag and which ate
 * the blockquote marker: every `> quoted` line arrived as the literal text
 * `&gt; quoted`. Document previews (`allowHtml`) were unaffected, so the same
 * markdown looked like two different documents depending on where it was
 * opened.
 */

import { describe, expect, test } from 'bun:test';
import { renderMarkdown } from '@/shared/lib/markdown/marked';

describe('blockquote rendering', () => {
  test('a quoted line is a blockquote in agent output', () => {
    const html = renderMarkdown('> quoted line');
    expect(html).toContain('<blockquote>');
    expect(html).toContain('quoted line');
    expect(html).not.toContain('&gt;');
  });

  test('nested `>>` stays nested', () => {
    const html = renderMarkdown('>> nested');
    expect(html.match(/<blockquote>/g)).toHaveLength(2);
  });

  test('a blank `>` line separates two quoted paragraphs', () => {
    const html = renderMarkdown('> first\n>\n> second');
    expect(html.match(/<blockquote>/g)).toHaveLength(1);
    expect(html).toContain('<p>first</p>');
    expect(html).toContain('<p>second</p>');
  });

  test('a literal `>` mid-line stays text', () => {
    const html = renderMarkdown('see > above');
    expect(html).not.toContain('<blockquote>');
    expect(html).toContain('&gt;');
  });

  test('the source HTML is still inert inside a quote', () => {
    const html = renderMarkdown('> <div align="center">x</div>');
    expect(html).not.toContain('<div');
    expect(html).toContain('&lt;div');
  });

  test('inline code in a quote is untouched', () => {
    const html = renderMarkdown('> use `a > b` here');
    expect(html).toContain('<code class="inline-code">a &gt; b</code>');
  });

  test('a document preview renders the same marker', () => {
    const html = renderMarkdown('> quoted line', { allowHtml: true });
    expect(html).toContain('<blockquote>');
  });
});
