/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's swipe-to-drawer gesture.
 *
 * These pin the rules a drawer swipe depends on, each of which was a way the
 * gesture would misbehave on a real phone: a vertical scroll must not open a
 * drawer, a horizontal carousel must keep its own drag, a caret drag in a text
 * field is not a drawer request, and a slow pan is not a flick.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { useSwipeGesture } from '@/client/hooks/ui/swipe-gesture';

let win: Window;
let container: HTMLElement;
let surface: HTMLElement;
let scroller: HTMLElement;
let field: HTMLElement;
let calls: string[];

function Probe({ enabled = true }: { enabled?: boolean }) {
  const handlers = useSwipeGesture({
    enabled,
    onSwipeLeft: () => calls.push('left'),
    onSwipeRight: () => calls.push('right'),
  });
  return h(
    'div',
    { 'data-surface': '', ...handlers },
    h('div', { 'data-scroller': '' }, 'a track wide enough to pan'),
    h('textarea', { 'data-field': '' }),
  );
}

async function mount(enabled = true): Promise<void> {
  await act(async () => {
    render(h(Probe, { enabled }), container);
  });
  surface = container.querySelector('[data-surface]') as HTMLElement;
  scroller = container.querySelector('[data-scroller]') as HTMLElement;
  field = container.querySelector('[data-field]') as HTMLElement;
}

/** A touch event carrying one finger, or none when the finger leaves. */
function touchEvent(type: string, x: number, y: number, fingers = 1): globalThis.TouchEvent {
  const event = new win.Event(type, { bubbles: true, cancelable: true }) as unknown as globalThis.TouchEvent;
  const touching = type === 'touchstart' || type === 'touchmove' ? fingers : 0;
  Object.defineProperty(event, 'touches', {
    value: Array.from({ length: touching }, () => ({ clientX: x, clientY: y })),
  });
  Object.defineProperty(event, 'changedTouches', {
    value: type === 'touchend' ? [{ clientX: x, clientY: y }] : [],
  });
  return event;
}

function gesture(source: Element, from: [number, number], to: [number, number], fingers = 1): void {
  source.dispatchEvent(touchEvent('touchstart', from[0], from[1], fingers));
  source.dispatchEvent(touchEvent('touchend', to[0], to[1]));
}

beforeEach(() => {
  win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
  container = document.createElement('div');
  document.body.appendChild(container);
  calls = [];
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
  vi.restoreAllMocks();
});

describe('useSwipeGesture', () => {
  test('a rightward swipe opens the left drawer', async () => {
    await mount();
    gesture(surface, [80, 200], [180, 210]);

    expect(calls).toEqual(['right']);
  });

  test('a leftward swipe opens the right drawer', async () => {
    await mount();
    gesture(surface, [250, 200], [150, 195]);

    expect(calls).toEqual(['left']);
  });

  test('a short horizontal drift is a tap, not a swipe', async () => {
    await mount();
    gesture(surface, [80, 200], [120, 205]);

    expect(calls).toEqual([]);
  });

  test('a mostly vertical drag is a scroll', async () => {
    await mount();
    gesture(surface, [80, 200], [140, 250]);

    expect(calls).toEqual([]);
  });

  test('a disabled gesture ignores a full swipe', async () => {
    await mount(false);
    gesture(surface, [80, 200], [180, 205]);

    expect(calls).toEqual([]);
  });

  test('a swipe that starts in a horizontal scroller belongs to it', async () => {
    await mount();
    scroller.style.overflowX = 'auto';
    Object.defineProperty(scroller, 'scrollWidth', { value: 400, configurable: true });
    Object.defineProperty(scroller, 'clientWidth', { value: 100, configurable: true });

    gesture(scroller, [80, 200], [180, 205]);

    expect(calls).toEqual([]);
  });

  test('a swipe that starts in a text field moves the caret', async () => {
    await mount();
    gesture(field, [80, 200], [180, 205]);

    expect(calls).toEqual([]);
  });

  test('a slow pan is not a flick', async () => {
    let now = 10_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    await mount();

    surface.dispatchEvent(touchEvent('touchstart', 80, 200));
    now += 900;
    surface.dispatchEvent(touchEvent('touchend', 180, 205));

    expect(calls).toEqual([]);
  });

  test('a second finger cancels the first', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 80, 200, 2));
    surface.dispatchEvent(touchEvent('touchend', 180, 205));

    expect(calls).toEqual([]);
  });

  test('a cancelled touch never fires', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 80, 200));
    surface.dispatchEvent(touchEvent('touchcancel', 80, 200));
    surface.dispatchEvent(touchEvent('touchend', 180, 205));

    expect(calls).toEqual([]);
  });
});
