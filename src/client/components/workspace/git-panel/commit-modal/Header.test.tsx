/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The header is the modal's only chrome: the mode switch, the filter and the
 * close control. These mounts pin the parts a screen reader and a keyboard
 * user depend on, plus the copy that changes with the mode.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Header } from '@/client/components/workspace/git-panel/commit-modal/Header';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
});

async function mount(isGraphMode: boolean): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(Header, {
        isGraphMode,
        onToggleMode: () => {},
        searchQuery: '',
        onSearchChange: () => {},
        onRefresh: () => {},
        onClose: () => {},
        totalCommits: 50,
        loadedCount: 50,
        totalCount: 1815,
        hasMore: true,
        branchValue: isGraphMode ? '' : 'refs/heads/main',
        branches: ['main'],
        workspaceBranch: 'main',
        onSelectBranch: () => {},
      }),
      container
    );
  });
  return container;
}

describe('commit modal header', () => {
  test('history mode names the page and its subtitle', async () => {
    const el = await mount(false);
    expect(el.textContent).toContain('History');
    expect(el.textContent).toContain('Browse recent commits and inspect changed files.');
  });

  test('graph mode names the page and its subtitle', async () => {
    const el = await mount(true);
    expect(el.textContent).toContain('Graph');
    expect(el.textContent).toContain('Follow branch topology and inspect commits.');
  });

  test('the mode buttons report which view is active', async () => {
    const history = await mount(false);
    expect(history.querySelector('button[aria-label="History view"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(history.querySelector('button[aria-label="Graph view"]')?.getAttribute('aria-pressed')).toBe('false');

    const graph = await mount(true);
    expect(graph.querySelector('button[aria-label="History view"]')?.getAttribute('aria-pressed')).toBe('false');
    expect(graph.querySelector('button[aria-label="Graph view"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  test('the phone drops the rect around the three header controls', async () => {
    const el = await mount(false);
    const switcher = el.querySelector('button[aria-label="History view"]')?.parentElement;

    // The segmented-control plate and the refresh border are desktop-only: on
    // the phone the row is icon-only, and only the active tab keeps a rect.
    expect(switcher?.classList.contains('bg-ink/5')).toBe(false);
    expect(switcher?.classList.contains('border')).toBe(false);
    expect(switcher?.classList.contains('lg:bg-ink/5')).toBe(true);

    const active = el.querySelector('button[aria-label="History view"]');
    // The selected fill is a 21px pill around the glyph (`p-1` + the 13px
    // mark), not the 36px phone control box: a 36px block around a 13px glyph
    // read too heavy.
    expect(active?.classList.contains('bg-ink/5')).toBe(false);
    const pill = active?.querySelector('svg')?.parentElement;
    expect(pill?.classList.contains('bg-ink/5')).toBe(true);
    expect(pill?.classList.contains('p-1')).toBe(true);
    // Centred, so the glyph sits in the middle of the control box instead of
    // being pushed left by the (hidden) label's padding.
    expect(active?.classList.contains('justify-center')).toBe(true);

    const refresh = el.querySelector('button[aria-label="Refresh commit history"]');
    expect(refresh?.classList.contains('border')).toBe(false);
    expect(refresh?.classList.contains('lg:border')).toBe(true);
  });

  test('the filter and the close control have accessible names', async () => {
    const el = await mount(false);
    expect(el.querySelector('input[aria-label="Filter commits"]')).toBeTruthy();
    expect(el.querySelector('button[aria-label="Close commit history"]')).toBeTruthy();
    expect(el.querySelector('button[aria-label="Refresh commit history"]')).toBeTruthy();
  });

  test('each mode exposes its own branch picker', async () => {
    expect((await mount(false)).querySelector('button[aria-label="History branch"]')).toBeTruthy();
    expect((await mount(true)).querySelector('button[aria-label="Graph branch"]')).toBeTruthy();
  });

  test('the close glyph is the phone header control box', async () => {
    const el = await mount(false);
    // The phone drawer's close mark is a 36px box inset 12px inside its card.
    // This control has to be the same box: `tap-target`'s 44px box put its
    // centre 4px right of the drawer's, and the old `-mr-1` another 4px.
    const close = el.querySelector('button[aria-label="Close commit history"]') as HTMLElement;
    expect(close.className).toContain('w-9');
    expect(close.className).toContain('h-9');
    expect(close.className).toContain('items-center');
    expect(close.className).toContain('justify-center');
    expect(close.className).not.toContain('tap-target');
    expect(close.className).not.toContain('-mr-1');
  });
});
