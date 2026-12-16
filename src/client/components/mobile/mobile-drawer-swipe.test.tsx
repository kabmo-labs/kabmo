/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone drawers' finger machinery.
 *
 * These pin the two behaviours a drag owns: the screen follows the finger and
 * settles open or back on release, and an edge drag that the system cancels
 * can still claim the back gesture on the main screen.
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

/** The platform took the touch — this is what an Android edge-back looks like. */
async function cancelDrag(): Promise<void> {
  await act(async () => swipe.swipeHandlers.onTouchCancel());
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

async function claimEdgeBack(): Promise<boolean> {
  let claimed = false;
  await act(async () => {
    claimed = swipe.consumeEdgeBack();
  });
  return claimed;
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

beforeEach(() => {
  vi.useFakeTimers();
  win = new Window({ url: 'http://localhost' });
  // A phone-sized viewport, so a drag's progress is a predictable fraction.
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

describe('a drag previews the drawer and settles on release', () => {
  test('a rightward drag follows the finger and commits past the threshold', async () => {
    await mount();
    await startDrag(80);
    await moveDrag(220);

    expect(swipe.sessionScreen.className).toContain('absolute');
    expect(swipe.sessionScreen.style?.transform).toBe('translateX(-65%)');

    await endDrag(220);
    await settle();

    expect(container.textContent).toBe('session');
    expect(swipe.sessionScreen.className).toContain('block');
  });

  test('a short drag snaps back without opening', async () => {
    await mount();
    await startDrag(80);
    await moveDrag(140);

    expect(swipe.sessionScreen.className).toContain('absolute');
    await endDrag(140);
    await settle();

    expect(container.textContent).toBe('main');
    expect(swipe.sessionScreen.className).toContain('hidden');
  });

  test('dragging back below the threshold cancels the open', async () => {
    await mount();
    await startDrag(80);
    await moveDrag(260);
    await moveDrag(120);

    expect(swipe.sessionScreen.style?.transform).toBe('translateX(-90%)');
    await endDrag(120);
    await settle();

    expect(container.textContent).toBe('main');
  });

  test('a leftward drag previews and opens the right screen', async () => {
    await mount();
    await startDrag(320);
    await moveDrag(180);

    expect(swipe.rightScreen.mounted).toBe(true);
    expect(swipe.rightScreen.className).toContain('absolute');
    expect(swipe.rightScreen.style?.transform).toBe('translateX(65%)');

    await endDrag(180);
    await settle();

    expect(container.textContent).toBe('right');
  });

  test('a cancelled leftward drag unmounts the right screen', async () => {
    await mount();
    await startDrag(320);
    await moveDrag(260);
    await endDrag(260);
    await settle();

    expect(container.textContent).toBe('main');
    expect(swipe.rightScreen.mounted).toBe(false);
  });

  test('a disabled swipe leaves both screens alone', async () => {
    await mount(false);
    await startDrag(80);
    await moveDrag(220);
    await endDrag(220);

    expect(container.textContent).toBe('main');
    expect(swipe.sessionScreen.className).toContain('hidden');
    expect(swipe.rightScreen.mounted).toBe(false);
  });
});

describe("Android's predictive-back stream drives the drawer", () => {
  test('start pins the left drawer, progress moves it, commit opens it', async () => {
    await mount();

    expect(await sendBackGesture('start', 'left', 0.2)).toBe(false);
    expect(swipe.sessionScreen.className).toContain('absolute');
    expect(swipe.sessionScreen.style?.transform).toBe('translateX(-80%)');

    expect(await sendBackGesture('progress', 'left', 0.65)).toBe(false);
    expect(swipe.sessionScreen.style?.transform).toBe('translateX(-35%)');

    expect(await sendBackGesture('commit', 'none', 0)).toBe(true);
    await settle();

    expect(container.textContent).toBe('session');
  });

  test('a cancelled stream snaps the drawer back', async () => {
    await mount();
    await sendBackGesture('start', 'right', 0.4);
    expect(swipe.rightScreen.className).toContain('absolute');

    expect(await sendBackGesture('cancel', 'right', 0.4)).toBe(false);
    await settle();

    expect(container.textContent).toBe('main');
    expect(swipe.rightScreen.mounted).toBe(false);
  });

  test('the right edge streams the panels screen', async () => {
    await mount();
    await sendBackGesture('start', 'right', 0.5);
    expect(swipe.rightScreen.style?.transform).toBe('translateX(50%)');

    expect(await sendBackGesture('commit', 'none', 0)).toBe(true);
    await settle();

    expect(container.textContent).toBe('right');
  });

  test('no edge means the button path, not a drawer', async () => {
    await mount();

    expect(await sendBackGesture('start', 'none', 0.5)).toBe(false);
    expect(swipe.sessionScreen.className).toContain('hidden');
    expect(await sendBackGesture('commit', 'none', 0)).toBe(false);
  });

  test('a disabled swipe ignores the stream', async () => {
    await mount(false);

    expect(await sendBackGesture('start', 'left', 0.5)).toBe(false);
    expect(swipe.sessionScreen.className).toContain('hidden');
    expect(await sendBackGesture('commit', 'none', 0)).toBe(false);
    expect(container.textContent).toBe('main');
  });
});

describe('an edge back gesture is claimed on the main screen', () => {
  test('a cancelled left-edge drag opens the sessions screen', async () => {
    await mount();
    await startDrag(5);
    await moveDrag(80);
    await cancelDrag();

    expect(await claimEdgeBack()).toBe(true);
    await settle();

    expect(container.textContent).toBe('session');
  });

  test('a cancelled right-edge drag opens the panels screen', async () => {
    await mount();
    await startDrag(395);
    await moveDrag(320);
    await cancelDrag();

    expect(await claimEdgeBack()).toBe(true);
    await settle();

    expect(container.textContent).toBe('right');
  });

  test('an edge touch that never became a drag leaves back alone', async () => {
    await mount();
    await startDrag(5);
    await cancelDrag();

    expect(await claimEdgeBack()).toBe(false);
    expect(container.textContent).toBe('main');
  });

  test('a finished edge drag is no longer a back claim', async () => {
    await mount();
    await startDrag(5);
    await moveDrag(80);
    await endDrag(80);
    await settle();

    expect(await claimEdgeBack()).toBe(false);
    expect(container.textContent).toBe('main');
  });

  test('a mid-screen drag is not a system-back claim', async () => {
    await mount();
    await startDrag(200);
    await moveDrag(300);
    await cancelDrag();

    expect(await claimEdgeBack()).toBe(false);
    expect(container.textContent).toBe('main');
  });

  test('the claim expires when the system cancels the back gesture', async () => {
    await mount();
    await startDrag(5);
    await moveDrag(80);
    await cancelDrag();
    await act(async () => {
      vi.advanceTimersByTime(700);
    });

    expect(await claimEdgeBack()).toBe(false);
    expect(container.textContent).toBe('main');
    expect(swipe.sessionScreen.className).toContain('hidden');
  });
});
