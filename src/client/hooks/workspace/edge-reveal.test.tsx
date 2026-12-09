/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The window edge as a hover target for a fully hidden column.
 *
 * Each case is a defect if it regresses: a sweep along the edge must not open
 * a panel, moving into the preview must keep it, leaving it must close it, and
 * a click/drag/touch must never be read as a hover.
 */

import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Window } from 'happy-dom';
import { usePanelPeek, type PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';
import { useEdgeReveal } from '@/client/hooks/workspace/edge-reveal';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const OPEN_MS = 5;
const CLOSE_MS = 5;
const PAST_BOTH = OPEN_MS + CLOSE_MS + 2;

let container: HTMLElement;
let handle: PanelPeekHandle;
let card: HTMLElement;
let row: HTMLElement;
let chat: HTMLElement;

interface ProbeProps {
  side?: 'left' | 'right';
  enabled?: boolean;
  view?: string | null;
  widthPx?: number;
  cardSelector?: string;
  ignoreSelector?: string;
}

function Probe({ side = 'left', enabled = true, view = 'files', widthPx = 8, cardSelector, ignoreSelector }: ProbeProps) {
  handle = usePanelPeek({ openDelayMs: OPEN_MS, closeDelayMs: CLOSE_MS });
  useEdgeReveal({
    side,
    enabled,
    view,
    peek: handle,
    widthPx,
    ...(cardSelector !== undefined ? { cardSelector } : {}),
    ...(ignoreSelector !== undefined ? { ignoreSelector } : {}),
  });
  return h('div', null, [
    h('div', { 'data-float-card': 'left' }, h('div', { 'data-panel-row': 'sessions' })),
    h('div', { 'data-float-card': 'right' }),
    h('div', { 'data-chat': '' }),
  ]);
}

function mount(props: ProbeProps = {}): void {
  if (container) {
    render(null, container);
    container.remove();
  }
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => render(h(Probe, props), container));
  card = container.querySelector('[data-float-card="left"]') as HTMLElement;
  row = container.querySelector('[data-panel-row]') as HTMLElement;
  chat = container.querySelector('[data-chat]') as HTMLElement;
}

function move(target: Element, x: number, y: number, init: MouseEventInit = {}): void {
  act(() => {
    target.dispatchEvent(new window.MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y, ...init }) as unknown as Event);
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

describe('useEdgeReveal', () => {
  test('a pointer settling in the left edge previews, and leaving before it cancels', () => {
    mount();
    move(chat, 4, 200);
    expect(handle.peek).toBeNull();
    advance(OPEN_MS + 1);
    expect(handle.peek).toEqual({ side: 'left', view: 'files' });

    // A second run: leaving the zone before the intent delay drops the timer.
    handle.clear();
    move(chat, 400, 200);
    move(chat, 4, 200);
    move(chat, 400, 200);
    advance(PAST_BOTH);
    expect(handle.peek).toBeNull();
  });

  test('moving from the edge into the preview keeps it, and leaving the card closes it', () => {
    mount();
    move(chat, 4, 200);
    advance(OPEN_MS);

    move(card, 40, 200);
    advance(PAST_BOTH);
    expect(handle.peek).not.toBeNull();

    // The card owns the close once the pointer is inside it.
    act(() => handle.release('left'));
    advance(CLOSE_MS + 1);
    expect(handle.peek).toBeNull();
  });

  test('the titlebar row is not part of the edge', () => {
    mount();
    move(chat, 4, 20);
    advance(PAST_BOTH);
    expect(handle.peek).toBeNull();
  });

  test('a held button, a touch pointer and a null view never open a preview', () => {
    mount();
    move(chat, 4, 200, { buttons: 1 });
    advance(PAST_BOTH);
    expect(handle.peek).toBeNull();

    render(null, container);
    mount({ view: null });
    move(chat, 4, 200);
    advance(PAST_BOTH);
    expect(handle.peek).toBeNull();

    render(null, container);
    mount({ enabled: false });
    move(chat, 4, 200);
    advance(PAST_BOTH);
    expect(handle.peek).toBeNull();
  });

  test('the right edge uses the window width, not the app width', () => {
    mount({ side: 'right' });
    move(chat, window.innerWidth - 2, 200);
    advance(OPEN_MS + 1);
    expect(handle.peek).toEqual({ side: 'right', view: 'files' });
  });

  test('a visible rail surface is a target, but its marks and the chrome beside it are not', () => {
    mount({ widthPx: 51, cardSelector: '[data-float-card="left"]', ignoreSelector: '[data-panel-row]' });

    // A mark keeps its own per-view preview; the edge must not pre-empt it.
    move(row, 25, 200);
    advance(PAST_BOTH);
    expect(handle.peek).toBeNull();

    // Past the raw edge, only the column's card counts: the footer/titlebar
    // beside the rail are not a reveal target.
    move(chat, 25, 200);
    advance(PAST_BOTH);
    expect(handle.peek).toBeNull();

    move(card, 25, 200);
    advance(OPEN_MS + 1);
    expect(handle.peek).toEqual({ side: 'left', view: 'files' });
  });
});
