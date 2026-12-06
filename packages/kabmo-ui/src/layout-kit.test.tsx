/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** The layout kit: stacks, grids, splits, scrolling and small utilities. */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  CopyButton,
  Divider,
  FileIcon,
  Grid,
  Kbd,
  ResizablePanel,
  ScrollArea,
  SplitPane,
  Stack,
  StickyHeader,
} from '@kabmo-labs/kabmo-ui/components';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'KeyboardEvent', 'PointerEvent'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
let window_: Window | null = null;
let container: HTMLDivElement;

function installDom(): void {
  window_ = new Window();
  const target = globalThis as unknown as Record<string, unknown>;
  const source = window_ as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = source[key];
  }
}

function restoreDom(): void {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    const value = nativeGlobals[key];
    if (value === undefined) delete target[key];
    else target[key] = value;
  }
  window_ = null;
}

beforeEach(() => {
  installDom();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDom();
});

describe('stacks and grids', () => {
  test('Stack and Grid carry direction and column count', () => {
    render(
      h('div', {}, [
        h(Stack, { key: 's', direction: 'row', gap: 3, align: 'center', children: [h('span', { key: 'a' }, 'a'), h('span', { key: 'b' }, 'b')] }),
        h(Grid, { key: 'g', columns: 3, children: h('span', {}, 'cell') }),
      ]),
      container,
    );
    const stack = container.querySelector('.flex') as HTMLElement;
    expect(stack.className).toContain('flex-row');
    expect(stack.className).toContain('gap-3');
    expect(stack.className).toContain('items-center');
    expect((container.querySelector('.grid') as HTMLElement).style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
  });

  test('SplitPane keeps both panes and a divider', () => {
    render(
      h(SplitPane, {
        split: 0.3,
        children: [h('p', { key: 'a' }, 'Left'), h('p', { key: 'b' }, 'Right')],
      }),
      container,
    );
    expect(container.textContent).toContain('Left');
    expect(container.textContent).toContain('Right');
    expect((container.firstElementChild?.firstElementChild as HTMLElement).style.flexBasis).toBe('30%');
  });

  test('ResizablePanel adjusts with the keyboard', async () => {
    render(
      h(ResizablePanel, {
        initial: 0.5,
        children: [h('p', { key: 'a' }, 'Left'), h('p', { key: 'b' }, 'Right')],
      }),
      container,
    );
    const handle = container.querySelector('[role="separator"]') as HTMLElement;
    expect(handle.getAttribute('aria-valuenow')).toBe('50');
    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(handle.getAttribute('aria-valuenow')).toBe('55');
  });

  test('ResizablePanel stops following the pointer after a cancel', async () => {
    render(
      h(ResizablePanel, {
        initial: 0.5,
        children: [h('p', { key: 'a' }, 'Left'), h('p', { key: 'b' }, 'Right')],
      }),
      container,
    );
    const handle = container.querySelector('[role="separator"]') as HTMLElement;
    const box = handle.parentElement as HTMLElement;
    box.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0 }) as DOMRect;

    await act(async () => {
      handle.dispatchEvent(new window.PointerEvent('pointerdown', { pointerId: 1, clientX: 50, bubbles: true }));
    });
    expect(handle.getAttribute('aria-valuenow')).toBe('50');

    await act(async () => {
      document.dispatchEvent(new window.PointerEvent('pointercancel', { pointerId: 1, bubbles: true }));
    });
    await act(async () => {
      document.dispatchEvent(new window.PointerEvent('pointermove', { pointerId: 1, clientX: 90, bubbles: true }));
    });
    // The cancelled gesture removed its listener; moving the pointer is ignored.
    expect(handle.getAttribute('aria-valuenow')).toBe('50');
  });
});

describe('regions', () => {
  test('ScrollArea and StickyHeader keep their scroll/sticky frame', () => {
    render(
      h(ScrollArea, { children: h(StickyHeader, { children: h('p', {}, 'Header') }) }),
      container,
    );
    expect((container.firstElementChild as HTMLElement).className).toContain('overflow-y-auto');
    expect((container.querySelector('.sticky') as HTMLElement).className).toContain('top-0');
  });

  test('Divider handles both orientations and a label', () => {
    render(
      h('div', {}, [
        h(Divider, { key: 'h' }),
        h(Divider, { key: 'v', orientation: 'vertical' }),
        h(Divider, { key: 'l', label: 'or' }),
      ]),
      container,
    );
    const separators = [...container.querySelectorAll('[role="separator"]')];
    expect(separators).toHaveLength(3);
    expect(separators[1].getAttribute('aria-orientation')).toBe('vertical');
    expect(container.textContent).toContain('or');
  });
});

describe('utilities', () => {
  test('Kbd and FileIcon render their marks', () => {
    render(
      h('div', {}, [h(Kbd, { key: 'k', children: '⌘K' }), h(FileIcon, { key: 'f', path: 'src/app.tsx' })]),
      container,
    );
    expect(container.querySelector('kbd')?.textContent).toBe('⌘K');
    expect(container.querySelector('span[aria-hidden="true"]')?.textContent).toBe('TS');
  });

  test('CopyButton writes to the clipboard and reports it', async () => {
    let written = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => { written = text; } },
    });
    render(h(CopyButton, { text: 'hello', label: 'Copy' }), container);
    const button = container.querySelector('button') as HTMLButtonElement;
    await act(async () => button.click());
    expect(written).toBe('hello');
    expect(button.textContent).toBe('Copied');
  });

  test('CopyButton reports a refused clipboard instead of doing nothing', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => { throw new Error('denied'); } },
    });
    render(h(CopyButton, { text: 'hello', label: 'Copy' }), container);
    const button = container.querySelector('button') as HTMLButtonElement;
    await act(async () => {
      button.click();
      await Promise.resolve();
    });
    expect(button.textContent).toBe('Copy failed');
  });
});
