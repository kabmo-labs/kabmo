/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's diff config, and the fact that both mount shapes use it.
 *
 * The bug: `@codemirror/merge`'s default `scanLimit: 500` gives up on a pair
 * whose FIRST-to-LAST changed character span is longer than 16 000 characters
 * and reports that whole span as rewritten. Measured through the real mounts, a
 * 5 000-line file with five edited lines 1 000 lines apart reported **4 001**
 * changed lines instead of five. The pure assertion pins the config; the
 * mounted one pins that `merge.ts` passes it to BOTH shapes — a config that
 * exists but is not wired is the same bug.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { Chunk } from '@codemirror/merge';
import { Text } from '@codemirror/state';

import { countChunks } from '@/client/components/workspace/diff-panel/changes';
import { PANEL_DIFF_CONFIG } from '@/client/components/workspace/diff-panel/diff-config';
import {
  mountSplitDiff,
  mountUnifiedDiff,
  type DiffViewHandle,
  type DiffViewOptions,
} from '@/client/components/workspace/diff-panel/merge';

/** A pair whose five edits are 1 000 lines apart — the span that triggered it. */
const BASE = Array.from(
  { length: 5000 },
  (_, i) => `export const value_${i} = computeSomething(${i}, "text-${i}", someArgument);`,
);
const NEXT = BASE.map((line, i) => (i % 1000 === 100 ? `CHANGED ${i}` : line));

const DOM_GLOBALS = [
  'window',
  'document',
  'navigator',
  'Node',
  'Element',
  'HTMLElement',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'getComputedStyle',
  'MutationObserver',
] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
const mounted: HTMLElement[] = [];

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterEach(() => {
  for (const node of mounted.splice(0)) node.remove();
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
});

function options(): DiffViewOptions {
  return {
    original: BASE.join('\n'),
    next: NEXT.join('\n'),
    language: 'typescript',
    wordWrap: true,
    collapse: 'diff',
    scrollTestId: 'diff-config-test',
    onScroller: () => {},
  };
}

function mount(mountFn: (parent: HTMLElement, options: DiffViewOptions) => DiffViewHandle): DiffViewHandle {
  const host = document.createElement('div');
  document.body.appendChild(host);
  mounted.push(host);
  return mountFn(host, options());
}

describe('the panel diff config', () => {
  test('five edits far apart count as five lines, not the span between them', () => {
    const a = Text.of(BASE);
    const b = Text.of(NEXT);
    expect(countChunks(a, b, Chunk.build(a, b, PANEL_DIFF_CONFIG))).toEqual({ additions: 5, deletions: 5 });
  });

  test('both mount shapes build their chunks with it', () => {
    for (const mountFn of [mountUnifiedDiff, mountSplitDiff]) {
      const handle = mount(mountFn);
      expect(handle.counts()).toEqual({ additions: 5, deletions: 5 });
      handle.destroy();
    }
  });
});
