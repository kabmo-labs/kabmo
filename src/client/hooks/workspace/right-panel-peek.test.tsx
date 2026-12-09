/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The right column's edge wiring: the window edge is a trigger only when the
 * whole side (rail included) is put away, and a peek the geometry could not
 * draw is dropped instead of sitting in state.
 */

import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Window } from 'happy-dom';
import type { PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';
import { useRightPanelPeek, useRightPanelPeekSettled } from '@/client/hooks/workspace/right-panel-peek';
import type { PanelNavStyle } from '@/shared/lib/workspace/panel-nav';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;
let handle: PanelPeekHandle;
let card: HTMLElement;
let chat: HTMLElement;

interface ProbeProps {
  open?: boolean;
  sideShown?: boolean;
  leaving?: boolean;
  nav?: PanelNavStyle;
  previewShown?: boolean;
}

function Probe({ open = false, sideShown = false, leaving = false, nav = 'rail', previewShown = true }: ProbeProps) {
  handle = useRightPanelPeek({ view: 'files', open, sideShown, leaving, nav });
  useRightPanelPeekSettled(handle, open, previewShown);
  return h('div', null, [
    h('div', { 'data-float-card': 'right' }, h('div', { 'data-panel-row': 'files' })),
    h('div', { 'data-chat': '' }),
  ]);
}

function mount(props: ProbeProps = {}): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => render(h(Probe, props), container));
  card = container.querySelector('[data-float-card="right"]') as HTMLElement;
  chat = container.querySelector('[data-chat]') as HTMLElement;
}

function move(target: Element, x: number, y = 200): void {
  act(() => {
    target.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }) as unknown as Event);
  });
}

function advance(ms: number): void {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  jest.useFakeTimers();
});

afterEach(() => {
  render(null, container);
  container.remove();
  jest.useRealTimers();
  restoreDomGlobals();
});

describe('useRightPanelPeek', () => {
  test('a hidden side opens the stored view from the window edge', () => {
    mount();
    move(chat, window.innerWidth - 2);
    advance(210);
    expect(handle.peek).toEqual({ side: 'right', view: 'files' });
  });

  test('a closed rail surface opens the stored view, but leaving does not', () => {
    mount({ sideShown: true });
    move(card, window.innerWidth - 25);
    advance(210);
    expect(handle.peek).toEqual({ side: 'right', view: 'files' });

    render(null, container);
    mount({ sideShown: true, leaving: true });
    move(card, window.innerWidth - 25);
    advance(210);
    expect(handle.peek).toBeNull();
  });

  test('the tab style has no rail, so its hidden strip is revealed from the edge', () => {
    mount({ sideShown: true, nav: 'tabs' });
    move(chat, window.innerWidth - 2);
    advance(210);
    expect(handle.peek).toEqual({ side: 'right', view: 'files' });
  });

  test('a peek the geometry could not draw is cleared', () => {
    mount({ previewShown: false });
    move(chat, window.innerWidth - 2);
    advance(210);
    expect(handle.peek).toBeNull();
  });
});
