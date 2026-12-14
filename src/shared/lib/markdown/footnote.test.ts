/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GFM footnotes, through `marked-footnote`.
 *
 * Marked has no footnote grammar of its own, so before the extension a
 * definition (`[^1]: note`) parsed as a LINK REFERENCE definition and the
 * reference (`text[^1]`) became a link whose href was the definition's text —
 * the reader saw `[^1]` point at a sentence. The extension numbers references
 * by first use and appends the `<section class="footnotes">` block, which the
 * sanitizer has to keep (ids, aria attributes, `data-footnote-*`) and the CSS
 * has to style.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import type { renderMarkdown as RenderMarkdown } from '@/shared/lib/markdown/marked';
import type { sanitizeHtml as SanitizeHtml } from '@/shared/lib/markdown/sanitize';

let renderMarkdown: typeof RenderMarkdown;
let sanitizeHtml: typeof SanitizeHtml;

const displaced: Record<string, unknown> = {};
const installed: Record<string, unknown> = {};

beforeAll(async () => {
  const win = new Window({ url: 'http://localhost' });
  for (const [key, value] of Object.entries({
    window: win,
    document: win.document,
    Node: win.Node,
    Element: win.Element,
    HTMLElement: win.HTMLElement,
  })) {
    displaced[key] = (globalThis as Record<string, unknown>)[key];
    installed[key] = value;
    (globalThis as Record<string, unknown>)[key] = value;
  }
  // Load-order boundary: `sanitize.ts` binds DOMPurify to the window that
  // exists when it is first called, so the DOM globals must already be here.
  ({ renderMarkdown } = await import('@/shared/lib/markdown/marked'));
  ({ sanitizeHtml } = await import('@/shared/lib/markdown/sanitize'));
});

afterAll(() => {
  for (const key of Object.keys(installed)) {
    if (displaced[key] === undefined) delete (globalThis as Record<string, unknown>)[key];
    else (globalThis as Record<string, unknown>)[key] = displaced[key];
  }
});

/** The sanitizer's happy-dom path unwraps the FIRST root of a fragment, so the
 *  fixture opens with prose — what a real answer does. */
const withProse = (markdown: string) => `Here is the answer.\n\n${markdown}`;

/** The per-render anchor prefix (`fn3-`), so a ref and its note can be paired. */
function footnotePrefix(html: string): string {
  return html.match(/id="(fn\d+-)footnote-ref-1"/)?.[1] ?? '';
}

describe('GFM footnotes', () => {
  test('a reference becomes a numbered superscript link', () => {
    const html = renderMarkdown('Teks dengan catatan[^1].\n\n[^1]: Catatan pertama.');
    const prefix = footnotePrefix(html);
    expect(prefix).not.toBe('');
    expect(html).toContain(`id="${prefix}footnote-ref-1" href="#${prefix}footnote-1" data-footnote-ref`);
    expect(html).toContain(`<li id="${prefix}footnote-1">`);
    expect(html).toContain(`aria-describedby="${prefix}footnote-label"`);
    expect(html).toContain('Catatan pertama.');
    // The definition line is consumed, never printed.
    expect(html).not.toContain('[^1]:');
  });

  test('references are numbered by first use, and the section follows that order', () => {
    const html = renderMarkdown('Satu[^b] dua[^a].\n\n[^a]: A.\n[^b]: B.');
    expect(html.indexOf('footnote-ref-b"')).toBeLessThan(html.indexOf('footnote-ref-a"'));
    const order = [...html.matchAll(/<li id="fn\d+-(footnote-[ab])">/g)].map((match) => match[1]);
    expect(order).toEqual(['footnote-b', 'footnote-a']);
    expect(html).toContain('>1</a></sup>');
    expect(html).toContain('>2</a></sup>');
  });

  test('two rendered documents do not share footnote ids', () => {
    const first = renderMarkdown('Satu[^1].\n\n[^1]: A.');
    const second = renderMarkdown('Dua[^1].\n\n[^1]: B.');
    expect(footnotePrefix(first)).not.toBe('');
    expect(footnotePrefix(first)).not.toBe(footnotePrefix(second));
  });

  test('a reference with no definition stays literal text', () => {
    const html = renderMarkdown('Tanpa definisi[^nope].');
    expect(html).toContain('[^nope]');
    expect(html).not.toContain('footnote-ref');
  });

  test('the sanitizer keeps the ids, links and data attributes the section needs', () => {
    const clean = sanitizeHtml(renderMarkdown(withProse('Teks[^1].\n\n[^1]: Catatan.')));
    const prefix = footnotePrefix(clean);
    expect(prefix).not.toBe('');
    expect(clean).toContain('<sup>');
    expect(clean).toContain(`id="${prefix}footnote-ref-1"`);
    expect(clean).toContain(`href="#${prefix}footnote-1"`);
    expect(clean).toContain('data-footnote-ref');
    expect(clean).toContain('class="footnotes"');
    expect(clean).toContain(`id="${prefix}footnote-label"`);
    expect(clean).toContain(`aria-describedby="${prefix}footnote-label"`);
  });

  test('a half-streamed reference does not throw', () => {
    expect(() => renderMarkdown('Teks[^1')).not.toThrow();
  });
});
