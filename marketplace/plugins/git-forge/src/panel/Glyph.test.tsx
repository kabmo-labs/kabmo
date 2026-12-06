/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Forge's inline glyphs carry the HOST's colour-mode key.
 *
 * The shapes are lucide geometry drawn as raw `<svg>` elements (a plugin bundle
 * gets no icon package), and the host's full-colour mode maps a glyph to its hue
 * — or to the signal it stands for — by its `lucide-<name>` class. Without the
 * class every icon in this panel stayed mono while the built-in panels beside it
 * were tinted. The signal row is the one worth pinning too: a failing pipeline's
 * warning must read as the palette's error colour, not as a random hue.
 *
 * Rendered with `h()` against happy-dom.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';

import { Glyph, ICON } from './Glyph';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Text', 'Element', 'SVGElement'] as const;
const saved = new Map<string, unknown>();
let container: HTMLElement;

beforeAll(() => {
  const win = new Window({ url: 'http://localhost/' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!saved.has(key)) saved.set(key, target[key]);
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (saved.has(key)) target[key] = saved.get(key);
    else delete target[key];
  }
});

afterEach(() => {
  if (container) render(null, container);
});

function classOf(path: string | readonly string[]): string | null {
  if (container) render(null, container);
  container = document.createElement('div');
  document.body.append(container);
  render(h(Glyph, { path }), container);
  return container.querySelector('svg')?.getAttribute('class') ?? null;
}

describe('the forge glyph', () => {
  test('carries the lucide key of the shape it copies', () => {
    expect(classOf(ICON.search)).toContain('lucide lucide-search');
    expect(classOf(ICON.pull)).toContain('lucide lucide-git-pull-request');
    expect(classOf(ICON.refresh)).toContain('lucide lucide-refresh-cw');
  });

  test('a warning keeps the key whose signal is the error colour', () => {
    expect(classOf(ICON.warning)).toContain('lucide lucide-alert-triangle');
  });
});
