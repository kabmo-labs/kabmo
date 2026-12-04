/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left dock's rail is a TOGGLE, like the right panel's.
 *
 * Clicking the view that is already on screen closes the column; clicking any
 * other view selects it and opens the column. The round trip is the assertion:
 * a collapse that hid the rail would leave no control to perform the second
 * click, so the rail must still be in the tree while the column is closed.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { Group } from '@/client/components/layout/desktop-layout/resizer';
import { LeftColumn } from '@/client/components/layout/desktop-layout/LeftColumn';
import { SessionStateProvider } from '@/client/components/common/session-state-provider/index';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const SESSION = 'left-rail-toggle';
let container: HTMLElement;

/** The real wiring, reduced to the two flags a rail click writes. */
function Harness() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('sessions');
  return h(Group, {
    orientation: 'horizontal',
    children: h(LeftColumn, {
      panelRef: { current: null },
      open,
      railEnabled: true,
      navStyle: 'rail',
      view,
      onSelectView: (panel: string) => {
        setView(panel);
        setOpen(true);
      },
      onCollapse: () => setOpen(false),
      width: 280,
      minWidth: 250,
      hasActiveContext: true,
      refreshKey: 0,
      onRefresh: () => {},
      onOpenFile: () => {},
      topBar: h('div', { 'data-test-topbar': '' }),
    }),
  });
}

const panel = () => container.querySelector('[data-panel-id="left-panel"]');
const rail = () => container.querySelector('nav[aria-label="Left panel views"]');
const sessionsButton = () =>
  container.querySelector('nav[aria-label="Left panel views"] button[aria-label="Sessions"]') as
    | HTMLButtonElement
    | null;
const body = () => container.querySelector('[data-float-card="left"] aside');

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  const target = globalThis as unknown as Record<string, unknown>;
  target.fetch = async (input: unknown) => {
    const url = String(input);
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (url.includes('/api/updates/check')) {
      const targetInfo = {
        current: null,
        latest: null,
        updateAvailable: false,
        installed: true,
        error: null,
      };
      return json({ kabmo: targetInfo, omp: targetInfo, checkedAt: new Date(0).toISOString() });
    }
    return json({ sessionId: SESSION, state: {} });
  };
});

afterAll(() => {
  restoreDomGlobals();
});

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
});

async function mount() {
  await act(async () => {
    render(h(SessionStateProvider, { sessionId: SESSION, children: h(Harness, null) }), container);
  });
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await Bun.sleep(5);
    });
  }
}

async function clickSessions() {
  await act(async () => {
    sessionsButton()?.click();
  });
  for (let i = 0; i < 4; i += 1) await act(async () => {});
}

describe('the rail toggles the left dock', () => {
  test('the closed column keeps the rail, so a second click can open it', async () => {
    await mount();

    // Closed, but NOT collapsed: the rail is the way back.
    expect(panel()?.getAttribute('data-panel-collapsed')).toBeNull();
    expect(rail()).toBeTruthy();
    // The left bar — the sidebar toggle — stays above the dock, so the rail
    // starts below it and the way back is not hidden with the panel.
    expect(container.querySelector('[data-test-topbar]')).toBeTruthy();
    expect(body()?.className).toContain('hidden');

    // Clicking the closed column's active mark opens the view and the bar.
    await clickSessions();
    expect(panel()?.getAttribute('data-panel-collapsed')).toBeNull();
    expect(container.querySelector('[data-test-topbar]')).toBeTruthy();
    expect(body()?.className).not.toContain('hidden');

    // Clicking the ACTIVE mark again closes the column, and the rail stays.
    await clickSessions();
    expect(panel()?.getAttribute('data-panel-collapsed')).toBeNull();
    expect(rail()).toBeTruthy();
    expect(container.querySelector('[data-test-topbar]')).toBeTruthy();
    expect(body()?.className).toContain('hidden');
  });
});
