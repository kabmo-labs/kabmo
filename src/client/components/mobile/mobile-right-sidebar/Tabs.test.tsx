/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's full-screen surface tabs.
 *
 * The editor and the diff share this strip, so these cases pin the contract a
 * phone user reaches for: every open file or diff is a named tab, selecting one
 * hands its id to the surface, closing one does not also select it, a missing
 * file is struck through, and the keyboard walks the same list.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { MobileSurfaceTabs } from '@/client/components/mobile/mobile-right-sidebar/Tabs';
import type { OpenedFile } from '@kabmo-labs/kabmo-app-contracts/fs';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const FILES: OpenedFile[] = [
  { id: 1, name: 'notes.txt', path: 'src/notes.txt' },
  { id: 'diff-working-src/a.ts', name: 'a.ts (Diff)', path: 'src/a.ts', isDiff: true },
];

let win: Window;
let container: HTMLElement;

beforeAll(() => {
  win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
});

afterAll(() => {
  restoreDomGlobals();
});

function mount(overrides: Partial<Parameters<typeof MobileSurfaceTabs>[0]> = {}) {
  container = document.createElement('div');
  document.body.append(container);
  act(() =>
    render(
      h(MobileSurfaceTabs, {
        files: FILES,
        activeId: 1,
        missingIds: new Set<number | string>(),
        onSelect: () => {},
        onClose: () => {},
        ...overrides,
      }),
      container,
    ),
  );
  return container;
}

const tabs = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[role="tab"]')];

describe('the phone surface tab strip', () => {
  test('draws one tab per open file and diff, marking the active one', () => {
    const root = mount();
    const chips = tabs(root);
    expect(chips.map((chip) => chip.querySelector('span')?.textContent)).toEqual(['notes.txt', 'a.ts (Diff)']);
    expect(chips[0]?.getAttribute('aria-selected')).toBe('true');
    expect(chips[1]?.getAttribute('aria-selected')).toBe('false');
  });

  test('selecting a tab hands its id to the surface', () => {
    const selected: Array<number | string> = [];
    const root = mount({ onSelect: (id) => selected.push(id) });
    act(() => tabs(root)[1]?.click());
    expect(selected).toEqual(['diff-working-src/a.ts']);
  });

  test('closing a tab does not select it', () => {
    const selected: Array<number | string> = [];
    const closed: Array<number | string> = [];
    const root = mount({
      onSelect: (id) => selected.push(id),
      onClose: (id) => closed.push(id),
    });
    const close = root.querySelector('[aria-label="Close notes.txt"]') as HTMLElement;
    act(() => close.click());
    expect(closed).toEqual([1]);
    expect(selected).toEqual([]);
  });

  test('a file deleted from disk is struck through and says why', () => {
    const root = mount({ missingIds: new Set([1]) });
    const name = [...tabs(root)[0]!.querySelectorAll('span')].find((span) => span.textContent === 'notes.txt');
    expect(name?.className).toContain('text-error-text');
    expect(name?.className).toContain('line-through');
    expect(tabs(root)[0]?.getAttribute('title')).toContain('file no longer exists');
  });

  test('a diff tab carries the git status badge', () => {
    const root = mount();
    const diffTab = tabs(root)[1]!;
    const badge = [...diffTab.querySelectorAll('span')].find((span) => span.textContent === 'M');
    expect(badge).toBeDefined();
    expect(badge?.getAttribute('title')).toBe('Modified');
  });

  test('the strip carries the surface close action', () => {
    let closed = 0;
    const root = mount({
      onCloseSurface: () => {
        closed += 1;
      },
      closeLabel: 'Close editor',
    });
    const close = root.querySelector('[aria-label="Close editor"]') as HTMLElement | null;
    expect(close).not.toBeNull();
    act(() => close?.click());
    expect(closed).toBe(1);
  });

  test('the active tab uses the right panel connected-tab surface', () => {
    const root = mount();
    const active = tabs(root)[0]!;
    const chip = active.parentElement as HTMLElement;
    expect(chip.className).toContain('bg-paper');
    expect(chip.className).toContain('rounded-t-md');
    expect(chip.className).toContain('border-x');
    expect(chip.className).toContain('border-t');
    expect(chip.className).toContain('border-ink/20');
    expect(chip.className).not.toContain('bg-ink');
    expect(chip.style.borderTopLeftRadius).toBe('8px');
    expect(chip.style.borderTopRightRadius).toBe('8px');
  });

  test('an inactive tab draws the shared hover plate behind it', () => {
    const root = mount();
    const wrapper = tabs(root)[1]!.closest('[data-editor-tab]') as HTMLElement;
    const hover = wrapper.querySelector('[data-mobile-tab-hover]') as HTMLElement | null;
    expect(hover).not.toBeNull();
    expect(hover?.className).toContain('top-0.5');
    expect(hover?.className).toContain('bottom-0');
    expect(hover?.className).toContain('rounded-t-md');
  });

  test('arrow keys move the selection and focus along the strip', () => {
    const selected: Array<number | string> = [];
    const root = mount({ onSelect: (id) => selected.push(id) });
    const chips = tabs(root);
    chips[0]?.focus();
    act(() => {
      chips[0]!.dispatchEvent(
        new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }) as unknown as Event,
      );
    });
    expect(selected).toEqual(['diff-working-src/a.ts']);
    expect(document.activeElement).toBe(chips[1]);
  });
});
