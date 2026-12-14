/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The server panel, rendered against a real shell bridge.
 *
 * Four rules are what this suite exists for, and each was a decision rather
 * than a style:
 *
 * 1. **A stopped server cannot be connected to.** The shell probes every URL
 *    before it answers, so `running: false` is a fact; the row says `Stopped`
 *    and its button is disabled rather than letting a click land on a blank
 *    window.
 * 2. **Only a server this shell started offers Stop.** A server found on the
 *    machine belongs to whoever started it — `kabmo serve` in a terminal — and a
 *    Stop here would kill a process somebody else is watching.
 * 3. **A phone is offered no Start.** `startable: false` is the fact the shell
 *    reports, and the control is ABSENT rather than disabled: a disabled button
 *    would promise a capability the phone does not have.
 * 4. **The trigger and the panel share ONE store.** Two copies is how a trigger
 *    says "running" over rows that say `Stopped`, and how two 4-second polls
 *    probe every server twice.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ServerControl } from '@/client/components/common/server-control';
import { MobileSessionHeader } from '@/client/components/mobile/mobile-session-sidebar/Header';
import type { ShellServersState } from '@/client/lib/shell/servers';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const state = (overrides: Partial<ShellServersState> = {}): ShellServersState => ({
  entries: [],
  detected: [],
  ...overrides,
});

const LOCAL: ShellServersState = state({
  entries: [
    { id: 'local:3001', label: 'Local :3001', url: 'http://127.0.0.1:3001', kind: 'managed', port: 3001, running: true, owned: true, version: '0.5.3', mode: 'prod', pid: 42, source: 'stored' },
    { id: 'remote:https://nas:8443', label: 'NAS', url: 'https://nas:8443', kind: 'remote', running: false, owned: false, source: 'stored' },
  ],
  detected: [
    { id: 'local:3000', label: 'Local :3000', url: 'http://127.0.0.1:3000', kind: 'managed', port: 3000, running: true, owned: false, version: '0.5.3', mode: 'dev', pid: 7, source: 'record' },
  ],
  activeId: 'local:3001',
  activeUrl: 'http://127.0.0.1:3001',
});

/** What the three desktop shells answer: they can start a server of their own. */
const DESKTOP = LOCAL;

/** What a phone answers: no spawning, no per-port records on the device. */
const PHONE: ShellServersState = state({
  entries: [
    { id: 'local:3001', label: 'Home NAS', url: 'http://192.168.1.10:3000', kind: 'remote', running: true, owned: false, version: '0.5.3', source: 'stored' },
    { id: 'remote:https://office', label: 'Office', url: 'https://office.example:3000', kind: 'remote', running: false, owned: false, source: 'stored' },
  ],
  activeId: 'local:3001',
  activeUrl: 'http://192.168.1.10:3000',
  startable: false,
});

let win: Window;
let container: HTMLElement;
let calls: Array<{ command: string; args?: Record<string, unknown> }>;

/**
 * The bridge the shells install. The test replaces it to answer, refuse, or hold
 * a reply open — the same door the shell uses, which is what makes this a test
 * of the bridge rather than of a stub only this suite knows about.
 */
function setShellCall(call: (method: string, params?: Record<string, unknown>) => Promise<unknown>) {
  const shellWindow = win as unknown as {
    __kabmoCall?: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  };
  shellWindow.__kabmoCall = call;
}

/**
 * Drop the mounted tree through PREACT, never by detaching its container.
 *
 * `mount()` cleared `document.body.innerHTML` before each render, which left the
 * previous tree MOUNTED and subscribed — its shell poll kept running — so a
 * later re-render landed after `afterEach` had restored the runner's globals:
 * `ReferenceError: document is not defined` from preact's portal teardown,
 * reported against whichever file ran next. Measured on the Windows gate of
 * release run 44514562224.
 */
function resetDom() {
  if (!container) return;
  act(() => render(null, container as never));
  win.document.body.innerHTML = '';
}

function mount(next: ShellServersState | Error, variant: 'nav' | 'chip' = 'nav', open = true) {
  calls = [];
  resetDom();
  container = win.document.createElement('div') as unknown as HTMLElement;
  win.document.body.appendChild(container as never);
  setShellCall(async (method, params) => {
    calls.push({ command: method, args: params });
    if (next instanceof Error) throw next;
    return next;
  });
  act(() => {
    render(h(ServerControl, { variant }), container as never);
  });
  if (open) {
    const trigger = container.querySelector('button');
    act(() => {
      (trigger as HTMLButtonElement | null)?.click();
    });
  }
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/**
 * The panel is PORTALLED to `document.body` (an `absolute` panel inside the
 * navbar's `z-20` stacking context lost to column content at equal or higher
 * numbers — see `Panel.tsx`), so the panel's words are read from the document
 * rather than from the trigger's own container.
 */
const text = () => (win.document.body.textContent ?? '').replace(/\s+/g, ' ').trim();

beforeEach(() => {
  win = new Window({ url: 'http://127.0.0.1:3001/' });
  installDomGlobals(win);
});

afterEach(() => {
  resetDom();
  restoreDomGlobals();
});

describe('ServerControl', () => {
  test('a browser renders nothing, because there is no shell to control', async () => {
    resetDom();
    container = win.document.createElement('div') as unknown as HTMLElement;
    win.document.body.appendChild(container as never);
    act(() => {
      render(h(ServerControl, { variant: 'chip' }), container as never);
    });
    await settle();
    expect((container.textContent ?? '').trim()).toBe('');
    expect(container.querySelector('button')).toBeNull();
  });

  test('lists the stored servers, the detected ones, and marks the active row', async () => {
    mount(DESKTOP);
    await settle();
    expect(text()).toContain('This window');
    expect(text()).toContain('Local :3001');
    expect(text()).toContain('NAS');
    expect(text()).toContain('Found on this machine');
    expect(text()).toContain('Local :3000');
    // The active row carries its own marker rather than a colour alone.
    expect(win.document.querySelector('[aria-label="Active"]')).not.toBeNull();
  });

  test('the trigger and the panel read ONE list — one read, not two polls', async () => {
    mount(DESKTOP);
    await settle();
    expect(calls.filter((call) => call.command === 'servers_state')).toHaveLength(1);
  });

  test('a stopped server is offered as Stopped and cannot be connected to', async () => {
    mount(DESKTOP);
    await settle();
    expect(text()).toContain('Stopped');
    const nas = [...win.document.querySelectorAll('button')].find((button) =>
      (button.textContent ?? '').includes('NAS'),
    );
    expect(nas).toBeDefined();
    expect(nas?.disabled).toBe(true);
  });

  test('Stop is offered only for a server this shell started', async () => {
    mount(DESKTOP);
    await settle();
    const stops = [...win.document.querySelectorAll('button')].filter((button) =>
      (button.getAttribute('aria-label') ?? '').startsWith('Stop '),
    );
    expect(stops.map((button) => button.getAttribute('aria-label'))).toEqual(['Stop Local :3001']);
  });

  /**
   * A server this shell spawned that has since died has no Stop (nothing to
   * stop) — and Remove used to be gated on `!owned`, so the row had NO action at
   * all and could not be cleared without reloading the page.
   */
  test('a dead server this shell spawned can still be removed', async () => {
    mount(state({
      entries: [
        { id: 'local:3000', label: 'Local :3000', url: 'http://127.0.0.1:3000', kind: 'managed', port: 3000, running: false, owned: true, source: 'stored' },
      ],
    }));
    await settle();
    expect(text()).toContain('Stopped');
    expect(win.document.querySelector('[aria-label="Stop Local :3000"]')).toBeNull();
    const remove = win.document.querySelector('[aria-label="Remove Local :3000"]');
    expect(remove).not.toBeNull();
    act(() => {
      (remove as unknown as HTMLButtonElement).click();
    });
    await settle();
    expect(calls.some((call) => call.command === 'servers_remove')).toBe(true);
  });

  /**
   * The shell owns ONE local server. The store refuses a second, so the panel
   * must not offer one; the note replaces the button while a server it started
   * is running.
   */
  test('Start is replaced by the running server, one at a time', async () => {
    mount(DESKTOP);
    await settle();
    expect(text()).not.toContain('Start a local server');
    expect(text()).toContain('Local :3001 is running');

    // A recorded server that died does not block: starting again is the restart.
    mount(state({
      entries: [
        { id: 'local:3001', label: 'Local :3001', url: 'http://127.0.0.1:3001', kind: 'managed', port: 3001, running: false, owned: true, source: 'stored' },
      ],
    }));
    await settle();
    expect(text()).toContain('Start a local server');
  });

  test('a phone is offered no Start, no local discovery, and labels the active server', async () => {
    mount(PHONE, 'chip');
    await settle();
    expect(text()).toContain('Home NAS');
    expect(text()).not.toContain('Start a local server');
    expect(text()).not.toContain('Found on this machine');
    const trigger = container.querySelector('[aria-label^="Server: Home NAS"]');
    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('Home NAS');
    const label = [...(trigger?.querySelectorAll('span') ?? [])].find(
      (span) => span.textContent === 'Home NAS',
    );
    expect(label?.className).toContain('truncate');
  });

  /**
   * The phone's trigger lives in the DRAWER's title bar, not in the chat header:
   * measured at 390px with a password set, the chat header has ~100px spare and
   * adding 40px left the session title 49px, while this row has ~158px spare.
   */
  test('the drawer header carries the chip, but only inside a shell', async () => {
    const mountHeader = () => {
      resetDom();
      container = win.document.createElement('div') as unknown as HTMLElement;
      win.document.body.appendChild(container as never);
      act(() => {
        render(h(MobileSessionHeader, { onClose: () => {} }), container as never);
      });
    };

    mountHeader();
    await settle();
    expect(container.querySelector('[aria-label="Choose a server"]')).toBeNull();

    setShellCall(async () => state());
    mountHeader();
    await settle();
    expect(container.querySelector('[aria-label="Choose a server"]')).not.toBeNull();
    // The drawer's own control is untouched.
    expect(container.querySelector('[aria-label="Close sidebar"]')).not.toBeNull();
  });

  test('a refused add shows the shell’s own sentence', async () => {
    mount(new Error("Use the server's root address — a base path is not supported."));
    await settle();
    expect(text()).toContain('root address');
  });

  /**
   * The refresh button's spin is the only sign the press did anything: a local
   * list answers in milliseconds, and the old `busy` flag was set by mutations
   * only, so the icon never turned. The floor keeps the spin visible.
   */
  test('the refresh button spins while the shell re-probes, then stops', async () => {
    mount(DESKTOP);
    await settle();
    const gate = Promise.withResolvers<void>();
    setShellCall(async (method) => {
      if (method === 'servers_state') await gate.promise;
      return DESKTOP;
    });
    const refresh = win.document.querySelector('[aria-label="Refresh servers"]') as unknown as HTMLButtonElement;
    act(() => {
      refresh.click();
    });
    await settle();
    expect(refresh.disabled).toBe(true);
    expect(refresh.querySelector('svg')?.getAttribute('class') ?? '').toContain('animate-spin');

    gate.resolve();
    const floor = Promise.withResolvers<void>();
    setTimeout(floor.resolve, 450);
    await floor.promise;
    await settle();
    expect(refresh.disabled).toBe(false);
    expect(refresh.querySelector('svg')?.getAttribute('class') ?? '').not.toContain('animate-spin');
  });

  /**
   * A failed Start used to leave its sentence in the panel until the page was
   * reloaded: the 4-second poll never cleared it, and the store outlives the
   * popover. The sentence is dismissible, and closing the panel drops it.
   */
  test('a refused start can be dismissed without reloading the page', async () => {
    mount(new Error('The local server exited during startup.'));
    await settle();
    expect(text()).toContain('exited during startup');
    const dismiss = win.document.querySelector('[aria-label="Dismiss the error"]') as unknown as HTMLButtonElement;
    expect(dismiss).not.toBeNull();
    act(() => {
      dismiss.click();
    });
    await settle();
    expect(text()).not.toContain('exited during startup');
  });
});
