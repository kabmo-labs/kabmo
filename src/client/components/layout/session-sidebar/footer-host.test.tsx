/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The sidebar footer's two homes, and the collapsed dock's unfold.
 *
 * The reported defect: collapsing the left column (`⌘B`) took the footer with
 * it, so Settings, the shortcut sheet and About were unreachable. The dock is
 * the answer, and these cases pin the parts that make it a dock rather than a
 * permanently expanded strip: one 44px card when closed, the FULL strip on
 * hover, and nothing at all when the column has no rail to collapse to.
 */

import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Window } from 'happy-dom';
import {
  FOOTER_DOCK_CLOSE_DELAY_MS,
  FOOTER_DOCK_OPEN_DELAY_MS,
  FooterHost,
  type FooterHostMode,
} from '@/client/components/layout/session-sidebar/FooterHost';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;

const calls: string[] = [];

function mount(mode: FooterHostMode, width = 300): void {
  act(() => {
    render(
      h(FooterHost, {
        mode,
        width,
        onSettings: () => calls.push('settings'),
        onKeyBindings: () => calls.push('keyboard'),
        onInfo: () => calls.push('info'),
      }),
      container,
    );
  });
}

const dock = () => container.querySelector('[data-footer-dock]') as HTMLElement | null;
const settings = () => container.querySelector('button[aria-label="Settings"]') as HTMLButtonElement | null;
const about = () => container.querySelector('button[aria-label="About Kabmo"]') as HTMLButtonElement | null;

async function advance(ms: number): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

function pointer(target: Element, type: string): void {
  act(() => {
    target.dispatchEvent(new Event(type));
  });
}

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  container = document.createElement('div');
  document.body.appendChild(container);
  calls.length = 0;
  jest.useFakeTimers();
});

afterEach(() => {
  render(null, container);
  container.remove();
  jest.useRealTimers();
  restoreDomGlobals();
});

describe('FooterHost', () => {
  test('the dock starts as one Settings mark, and hovering unfolds the full strip', async () => {
    mount('dock');
    const card = dock();
    expect(card).toBeTruthy();
    // The 44px face is not the strip clipped: only Settings is in the tree.
    expect(settings()).toBeTruthy();
    expect(about()).toBeNull();
    expect(card?.style.width).toBe('51px');
    // The composer card is `relative z-30` and the chat column comes later in
    // the tree; the dock must outrank it or it renders UNDER the composer when
    // it unfolds over the chat's bottom-left.
    expect(card?.className).toContain('z-40');
    // The dock is out of flow, so it reserves its own height in the column:
    // without this the rail card runs BEHIND the footer (the collision).
    const spacer = container.querySelector('[data-footer-dock-spacer]') as HTMLElement | null;
    expect(spacer).toBeTruthy();
    expect(spacer?.style.height).toBe('40px');

    pointer(card as Element, 'pointerenter');
    await advance(FOOTER_DOCK_OPEN_DELAY_MS);
    expect(about()).toBeTruthy();
    expect(card?.style.width).toBe('300px');
  });

  test('leaving folds it back after the grace, and no hover means no strip', async () => {
    mount('dock');
    expect(about()).toBeNull();
    await advance(FOOTER_DOCK_CLOSE_DELAY_MS * 2);
    expect(about()).toBeNull();
  });

  test('leaving folds the strip back to the dock', async () => {
    mount('dock');
    pointer(dock() as Element, 'pointerenter');
    await advance(FOOTER_DOCK_OPEN_DELAY_MS);
    expect(about()).toBeTruthy();

    pointer(dock() as Element, 'pointerleave');
    await advance(FOOTER_DOCK_CLOSE_DELAY_MS);
    expect(about()).toBeNull();
    expect(dock()?.style.width).toBe('51px');
  });

  test('an open column draws the strip in its card, not the dock', () => {
    mount('strip');
    expect(dock()).toBeNull();
    expect(about()).toBeTruthy();
    expect(settings()?.closest('[data-float-card="footer"]')).toBeTruthy();
  });

  test('a column with no rail draws nothing', () => {
    mount('hidden');
    expect(container.textContent).toBe('');
  });
});
