/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Closing a drawer by dragging it back out (or with the system back stream).
 *
 * Opening lives in `mobile-drawer-swipe.test`; this file pins the reverse
 * direction: a drawer follows the finger out, settles closed past the
 * threshold, snaps back open before it, and ignores the direction that would
 * open its twin.
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { useMobileDrawerSwipe } from '@/client/components/mobile/mobile-drawer-swipe';
import type { MobileDrawerSwipe } from '@/client/components/mobile/mobile-drawer-swipe-model';
import { dispatchBackGesture, type BackGestureEdge, type BackGesturePhase } from '@/client/lib/native/back';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let win: Window;
let container: HTMLElement;
let swipe: MobileDrawerSwipe;

function Probe({ enabled = true }: { enabled?: boolean }) {
  const [screen, setScreen] = useState<'main' | 'session' | 'right'>('main');
  swipe = useMobileDrawerSwipe({
    enabled,
    sessionOpen: screen === 'session',
    rightOpen: screen === 'right',
    openLeft: () => setScreen('session'),
    openRight: () => setScreen('right'),
    closeDrawer: () => setScreen('main'),
  });
  return h('p', null, screen);
}

async function mount(enabled = true): Promise<void> {
  await act(async () => {
    render(h(Probe, { enabled }), container);
  });
}

/** A touch event carrying one finger, or none when the finger leaves. */
function touchEvent(type: string, x: number, y: number): globalThis.TouchEvent {
  const event = new win.Event(type, { bubbles: true, cancelable: true }) as unknown as globalThis.TouchEvent;
  Object.defineProperty(event, 'touches', {
    value: type === 'touchstart' || type === 'touchmove' ? [{ clientX: x, clientY: y }] : [],
  });
  Object.defineProperty(event, 'changedTouches', {
    value: type === 'touchend' ? [{ clientX: x, clientY: y }] : [],
  });
  return event;
}

async function startDrag(x: number): Promise<void> {
  await act(async () => swipe.swipeHandlers.onTouchStart(touchEvent('touchstart', x, 300)));
}

async function moveDrag(x: number): Promise<void> {
  await act(async () => swipe.swipeHandlers.onTouchMove(touchEvent('touchmove', x, 302)));
}

async function endDrag(x: number): Promise<void> {
  await act(async () => swipe.swipeHandlers.onTouchEnd(touchEvent('touchend', x, 302)));
}

async function sendBackGesture(
  phase: BackGesturePhase,
  edge: BackGestureEdge,
  progress: number,
): Promise<boolean> {
  let handled = false;
  await act(async () => {
    handled = dispatchBackGesture({ phase, edge, progress });
  });
  return handled;
}

/** Run the settle transition, then any presence exit it starts. */
async function settle(): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(200);
  });
  await act(async () => {
    vi.advanceTimersByTime(200);
  });
}

/** Open the sessions screen with a committed rightward drag. */
async function openLeft(): Promise<void> {
  await startDrag(80);
  await moveDrag(220);
  await endDrag(220);
  await settle();
}

/** Open the panels screen with a committed leftward drag. */
async function openRight(): Promise<void> {
  await startDrag(320);
  await moveDrag(180);
  await endDrag(180);
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  win = new Window({ url: 'http://localhost' });
  Object.defineProperty(win, 'innerWidth', { value: 400, configurable: true });
  installDomGlobals(win);
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  restoreDomGlobals();
  vi.useRealTimers();
});

describe('a reverse drag closes the open drawer', () => {
  test('a leftward drag on the sessions drawer follows the finger and closes it', async () => {
    await mount();
    await openLeft();

    await startDrag(320);
    await moveDrag(200);

    expect(swipe.sessionScreen.className).toContain('pointer-events-none');
    expect(swipe.sessionScreen.style?.transform).toBe('translateX(-30%)');

    await moveDrag(20);
    expect(swipe.sessionScreen.style?.transform).toBe('translateX(-75%)');
    await endDrag(20);
    await settle();

    expect(container.textContent).toBe('main');
    expect(swipe.sessionScreen.className).toContain('hidden');
  });

  test('a short reverse drag snaps the drawer back open', async () => {
    await mount();
    await openLeft();

    await startDrag(320);
    await moveDrag(200);
    await endDrag(200);
    await settle();

    expect(container.textContent).toBe('session');
    expect(swipe.sessionScreen.className).toContain('block');
    expect(swipe.sessionScreen.style?.transform).toBeUndefined();
  });

  test('dragging out and back in cancels the close', async () => {
    await mount();
    await openLeft();

    await startDrag(320);
    await moveDrag(20);
    await moveDrag(120);
    // 1 - 200/400 = 0.5, above the commit threshold.
    expect(swipe.sessionScreen.style?.transform).toBe('translateX(-50%)');
    await endDrag(120);
    await settle();

    expect(container.textContent).toBe('session');
  });

  test('a rightward drag on the panels drawer closes it', async () => {
    await mount();
    await openRight();

    await startDrag(80);
    await moveDrag(200);
    expect(swipe.rightScreen.style?.transform).toBe('translateX(30%)');

    await moveDrag(380);
    expect(swipe.rightScreen.style?.transform).toBe('translateX(75%)');
    await endDrag(380);
    await settle();

    expect(container.textContent).toBe('main');
    expect(swipe.rightScreen.mounted).toBe(false);
  });

  test('the opposite-direction drag over an open drawer is ignored', async () => {
    await mount();
    await openRight();

    await startDrag(320);
    await moveDrag(200);
    await endDrag(200);
    await settle();

    expect(container.textContent).toBe('right');
    expect(swipe.rightScreen.className).toContain('presence-fade');
  });

  test('the back stream closes an open drawer', async () => {
    await mount();
    await openRight();

    expect(await sendBackGesture('start', 'right', 0.1)).toBe(false);
    // Back progress 0.1 maps to drawer progress 0.9.
    expect(swipe.rightScreen.style?.transform).toBe('translateX(10%)');
    expect(await sendBackGesture('progress', 'right', 0.9)).toBe(false);
    expect(swipe.rightScreen.style?.transform).toBe('translateX(90%)');
    expect(await sendBackGesture('commit', 'none', 0)).toBe(true);
    await settle();

    expect(container.textContent).toBe('main');
  });
});
