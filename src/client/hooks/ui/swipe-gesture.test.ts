/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The live horizontal drag the phone drawers follow.
 *
 * These pin the rules an interactive drawer depends on, each of which was a
 * way the gesture would misbehave on a real phone: a vertical scroll must not
 * preview a drawer, a horizontal carousel must keep its own drag, a caret drag
 * in a text field is not a drawer request, and the caller must hear every move
 * so the drawer can follow the finger and a reverse drag can cancel.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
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
let events: string[];
let edges: string[];

function Probe({ enabled = true }: { enabled?: boolean }) {
  const handlers = useSwipeGesture({
    enabled,
    onStart: (direction) => events.push(`start:${direction}`),
    onMove: (dx) => events.push(`move:${dx}`),
    onEnd: (dx) => events.push(`end:${dx}`),
    onCancel: () => events.push('cancel'),
    onEdge: (edge) => edges.push(edge),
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

/** A touch event carrying `fingers` fingers, or none when the finger leaves. */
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

function drag(source: Element, from: [number, number], to: [number, number]): void {
  source.dispatchEvent(touchEvent('touchstart', from[0], from[1]));
  source.dispatchEvent(touchEvent('touchmove', to[0], to[1]));
  source.dispatchEvent(touchEvent('touchend', to[0], to[1]));
}

beforeEach(() => {
  win = new Window({ url: 'http://localhost' });
  Object.defineProperty(win, 'innerWidth', { value: 400, configurable: true });
  installDomGlobals(win);
  container = document.createElement('div');
  document.body.appendChild(container);
  events = [];
  edges = [];
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
});

describe('useSwipeGesture', () => {
  test('a rightward drag reports start, every move, and the release', async () => {
    await mount();
    drag(surface, [80, 200], [180, 205]);

    expect(events).toEqual(['start:right', 'move:100', 'end:100']);
  });

  test('a leftward drag reports the opposite direction', async () => {
    await mount();
    drag(surface, [250, 200], [150, 195]);

    expect(events).toEqual(['start:left', 'move:-100', 'end:-100']);
  });

  test('a touch that never moves is a tap', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 80, 200));
    surface.dispatchEvent(touchEvent('touchend', 80, 200));

    expect(events).toEqual([]);
  });

  test('a short horizontal drift is a tap, not a drag', async () => {
    await mount();
    drag(surface, [80, 200], [88, 202]);

    expect(events).toEqual([]);
  });

  test('a mostly vertical drag is a scroll and stays abandoned', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 80, 200));
    surface.dispatchEvent(touchEvent('touchmove', 85, 260));
    // A later horizontal drift belongs to the scroll, not to a drawer.
    surface.dispatchEvent(touchEvent('touchmove', 220, 260));
    surface.dispatchEvent(touchEvent('touchend', 220, 260));

    expect(events).toEqual([]);
  });

  test('a disabled gesture ignores a full drag', async () => {
    await mount(false);
    drag(surface, [80, 200], [180, 205]);

    expect(events).toEqual([]);
  });

  test('a drag that starts in a horizontal scroller belongs to it', async () => {
    await mount();
    scroller.style.overflowX = 'auto';
    Object.defineProperty(scroller, 'scrollWidth', { value: 400, configurable: true });
    Object.defineProperty(scroller, 'clientWidth', { value: 100, configurable: true });

    drag(scroller, [80, 200], [180, 205]);

    expect(events).toEqual([]);
  });

  test('a drag that starts in a text field moves the caret', async () => {
    await mount();
    drag(field, [80, 200], [180, 205]);

    expect(events).toEqual([]);
  });

  test('a second finger cancels the first', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 80, 200, 2));
    surface.dispatchEvent(touchEvent('touchend', 180, 205));

    expect(events).toEqual([]);
  });

  test('a cancelled touch reports the abandon', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 80, 200));
    surface.dispatchEvent(touchEvent('touchmove', 160, 205));
    surface.dispatchEvent(touchEvent('touchcancel', 160, 205));

    expect(events).toEqual(['start:right', 'move:80', 'cancel']);
  });

  test('a touch at the left edge is reported as a system-back candidate', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 5, 300));
    surface.dispatchEvent(touchEvent('touchend', 5, 300));

    expect(edges).toEqual(['left']);
  });

  test('a touch at the right edge is reported as a system-back candidate', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 396, 300));
    surface.dispatchEvent(touchEvent('touchend', 396, 300));

    expect(edges).toEqual(['right']);
  });

  test('a touch in the middle is not an edge', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 200, 300));
    surface.dispatchEvent(touchEvent('touchend', 200, 300));

    expect(edges).toEqual([]);
  });

  test('a text field owns its edge touch too', async () => {
    await mount();
    field.dispatchEvent(touchEvent('touchstart', 5, 300));
    field.dispatchEvent(touchEvent('touchend', 5, 300));

    expect(edges).toEqual([]);
  });

  test('dragging back still reports every move and the final travel', async () => {
    await mount();
    surface.dispatchEvent(touchEvent('touchstart', 80, 200));
    surface.dispatchEvent(touchEvent('touchmove', 160, 205));
    surface.dispatchEvent(touchEvent('touchmove', 60, 202));
    surface.dispatchEvent(touchEvent('touchend', 60, 202));

    expect(events).toEqual(['start:right', 'move:80', 'move:-20', 'end:-20']);
  });
});
