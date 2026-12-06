/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's inline glyphs carry the HOST's colour-mode key.
 *
 * The shapes are lucide geometry drawn as raw `<svg>` elements (a plugin bundle
 * gets no icon package), and the host's full-colour mode maps a glyph to its hue
 * or signal by its `lucide-<name>` class. Without the class every icon in this
 * panel stayed mono while the built-in panels beside it were tinted — the
 * difference the plugin is supposed to erase. A wrong key would silently fall
 * back to one default hue, so the mapped and unmapped cases are both pinned.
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

describe('the runner glyph', () => {
  test('carries the lucide key of the shape it copies', () => {
    expect(classOf(ICON.refresh)).toContain('lucide lucide-refresh-cw');
    expect(classOf(ICON.trash)).toContain('lucide lucide-trash-2');
    expect(classOf(ICON.play)).toContain('lucide lucide-play');
  });

  test('a mark with no lucide twin stays unclassed', () => {
    // The panel's own framed-play mark means "Runner", which no lucide glyph
    // does; tinting it by a borrowed name would claim a meaning it lacks.
    expect(classOf(ICON.runner)).toBeNull();
  });
});
