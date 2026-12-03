/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The defect these pin: a model that writes `**Before **every **word` produces
 * delimiters CommonMark cannot pair, so the thought rendered with the literal
 * asterisks visible on every word. The heal is narrow on purpose — balanced
 * emphasis, code spans, fenced blocks and untouched paragraphs must all keep
 * their bytes, or the fix trades one wrong render for another.
 */

import { describe, expect, test } from 'bun:test';
import { healDegenerateEmphasis } from '@/shared/lib/markdown/degenerate-emphasis';
import { renderMarkdown } from '@/shared/lib/markdown/marked';

describe('healDegenerateEmphasis', () => {
  test('drops the per-word markers CommonMark cannot pair', () => {
    const source = '**It **is **a **public **competitor **entry; **we **must **not **copy.';
    expect(healDegenerateEmphasis(source)).toBe('It is a public competitor entry; we must not copy.');
  });

  test('leaves balanced emphasis alone', () => {
    const source = 'engine **exact 0 bad/1000** and **1179** payload; **a** **b** **c**.';
    expect(healDegenerateEmphasis(source)).toBe(source);
  });

  test('needs three space-closed runs before it touches a paragraph', () => {
    const source = 'Typo **bold **and then **again **twice only.';
    expect(healDegenerateEmphasis(source)).toBe(source);
  });

  test('keeps inline code spans byte-identical', () => {
    const source = '**We **can **find **it **in **prose: `src/**/*.ts` stays.';
    expect(healDegenerateEmphasis(source)).toBe('We can find it in prose: `src/**/*.ts` stays.');
  });

  test('keeps fenced blocks byte-identical', () => {
    const source = '**We **can **find **it **in **prose.\n\n```ts\nconst glob = "src/**/*.ts";\n**a **b **c\n```\n';
    const healed = healDegenerateEmphasis(source);
    expect(healed.startsWith('We can find it in prose.')).toBe(true);
    expect(healed).toContain('```ts\nconst glob = "src/**/*.ts";\n**a **b **c\n```');
  });

  test('scopes the heal to the decorated paragraph', () => {
    const source = 'Normal **strong** stays.\n\n**We **can **find **it **in **prose.';
    expect(healDegenerateEmphasis(source)).toBe('Normal **strong** stays.\n\nWe can find it in prose.');
  });

  test('treats a CRLF blank line as a paragraph boundary too', () => {
    const source = '**We **can **find **it **in **prose.\r\n\r\nNormal **strong** stays.';
    expect(healDegenerateEmphasis(source)).toBe('We can find it in prose.\r\n\r\nNormal **strong** stays.');
  });
});

describe('renderMarkdown of a decorated thought', () => {
  test('renders the words, keeps genuine bold and leaks no asterisks', () => {
    const html = renderMarkdown('**It **is **a **public **competitor **entry.\n\nA **1179** payload stays bold.');
    expect(html).toContain('It is a public competitor entry.');
    expect(html).toContain('<strong>1179</strong>');
    expect(html.split('<p>')[1]).not.toContain('**');
  });
});
