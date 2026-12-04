/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rail hover preview's state machine.
 *
 * Three behaviours are the whole contract, and each is a defect if it regresses:
 * a hover must SETTLE before it opens (the rail is a strip the pointer crosses
 * on its way to the window edge), leaving the mark must only cancel a pending
 * preview (the pointer is on its way into the view), and leaving the CARD must
 * close after a short grace that a re-entry cancels.
 *
 * Time is driven with fake timers, not real waits: a test that sleeps "long
 * enough" is a race with the CI clock.
 */

import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Window } from 'happy-dom';
import { usePanelPeek, type PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const OPEN_MS = 5;
const CLOSE_MS = 5;
const PAST_BOTH = OPEN_MS + CLOSE_MS + 2;

let container: HTMLElement;
let handle: PanelPeekHandle;

function Probe() {
  handle = usePanelPeek({ openDelayMs: OPEN_MS, closeDelayMs: CLOSE_MS });
  return h('div', null);
}

function mount(): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => render(h(Probe, null), container));
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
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

describe('usePanelPeek', () => {
  test('a hover opens the preview only after the intent delay', async () => {
    mount();
    handle.intent('left', 'git');
    expect(handle.peek).toBeNull();

    await advance(OPEN_MS - 1);
    expect(handle.peek).toBeNull();

    await advance(2);
    expect(handle.peek).toEqual({ side: 'left', view: 'git' });
  });

  test('leaving the mark before the delay cancels the pending preview', async () => {
    mount();
    handle.intent('left', 'git');
    handle.cancelIntent();

    await advance(PAST_BOTH);
    expect(handle.peek).toBeNull();
  });

  test('moving to another mark switches immediately while one is open', async () => {
    mount();
    handle.intent('left', 'git');
    await advance(OPEN_MS);

    handle.intent('left', 'terminal');
    await advance(0);
    expect(handle.peek?.view).toBe('terminal');
  });

  test('leaving the card closes after the grace, and a re-entry cancels it', async () => {
    mount();
    handle.intent('right', 'files');
    await advance(OPEN_MS);
    expect(handle.peek).toEqual({ side: 'right', view: 'files' });

    handle.release('right');
    // Back inside the card before the grace expires: the preview survives.
    handle.hold();
    await advance(PAST_BOTH);
    expect(handle.peek).not.toBeNull();

    handle.release('right');
    await advance(CLOSE_MS + 1);
    expect(handle.peek).toBeNull();
  });

  test('the other card leaving does not close this side, and clear forgets it outright', async () => {
    mount();
    handle.intent('left', 'git');
    await advance(OPEN_MS);

    handle.release('right');
    await advance(PAST_BOTH);
    expect(handle.peek?.side).toBe('left');

    handle.clear();
    await advance(0);
    expect(handle.peek).toBeNull();
  });
});
