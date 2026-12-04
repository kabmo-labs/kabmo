/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The mounted phone LEFT drawer, shared by its behaviour and layout suites.
 *
 * Both suites start the same tree — real provider, real drawer — and a second
 * copy of the DOM globals, the fetch stub and the mount would let one suite
 * assert against a harness the other no longer runs. The hooks themselves stay
 * in each test file (`beforeAll(installDrawerHarness)`): `bun test` scopes them
 * per file, and a module that registers them would attach them to whichever
 * file imported it first.
 */

import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { MobileSessionSidebar } from '@/client/components/mobile/SessionSidebar';
import { SessionStateProvider } from '@/client/components/common/session-state-provider/index';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { resetSessionStateStore } from '@/shared/lib/workspace/session-state/store';
import { writeLeftDock } from '@/shared/lib/workspace/left-dock';
import { silenceRealtime, restoreRealtime } from '@/test-support/silent-socket';

const DOM_GLOBALS = [
  'window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement',
  'Event', 'MouseEvent', 'KeyboardEvent',
] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};

let win: Window | undefined;
let container: HTMLElement | undefined;
let realFetch: typeof fetch | undefined;

/** Counts the workspace-refresh requests the drawer makes. */
export const refreshCalls = { count: 0 };

/** A built-in view placed on the dock, so the catalog has something to open. */
const PLACED = 'files';

export function installDrawerHarness(): void {
  realFetch = globalThis.fetch;
  // Answers EVERY endpoint with an empty JSON object: the drawer reads the
  // session blob, and opening its catalog triggers the update flow's own read.
  // A single canned body is enough for both, and one stub keeps a missing
  // endpoint from failing as an unrelated `undefined` deeper in a hook.
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ state: {}, kabmo: {}, omp: {} }), {
      status: 200,
    })) as unknown as typeof fetch;
  win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (!(key in nativeGlobals)) nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
}

export async function teardownDrawerHarness(): Promise<void> {
  await act(async () => {
    await Bun.sleep(60);
  });
  if (realFetch) globalThis.fetch = realFetch;
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    const value = nativeGlobals[key];
    if (value === undefined) delete target[key];
    else target[key] = value;
  }
  win = undefined;
}

/** Start a case: a fresh container, a clean store and a silent socket. */
export function resetDrawerHarness(): HTMLElement {
  silenceRealtime();
  refreshCalls.count = 0;
  // The store is a module singleton: a tab set left by one test would seed the
  // next one's drawer.
  resetSessionStateStore();
  container = document.createElement('div');
  document.body.appendChild(container);
  primeKabmoSettings({});
  return container;
}

export async function disposeDrawerHarness(): Promise<void> {
  const target = container;
  if (target) {
    await act(() => {
      render(null, target);
    });
    target.remove();
    container = undefined;
  }
  restoreRealtime();
}

/** Mount the drawer with a given style and rail state. */
export async function mountDrawer(
  mountInto: HTMLElement,
  style: 'classic' | 'tabs',
  railEnabled = true,
): Promise<void> {
  primeKabmoSettings({ mobileLeftPanelNav: style });
  // The rail switch and the placement are ONE global setting
  // (`omp_left_panels`), read through `useLeftDock`. Writing them before the
  // mount is what the user's Settings click and a drop do. A placed panel is
  // what gives the catalog a second card to open.
  writeLeftDock({ enabled: railEnabled, panels: [PLACED] });
  await act(async () => {
    render(
      h(SessionStateProvider, {
        sessionId: 'session-left-drawer-nav',
        children: h(MobileSessionSidebar, {
          activeSessionId: null,
          onSelectSession: () => {},
          onNewSession: () => {},
          onNewSessionForFolder: () => {},
          onOpenWorkspacePanels: () => {},
          onClose: () => {},
          // The drawer's `onRefresh` is the WORKSPACE refresh the layout hands
          // down (`LayoutWrapper` passes `handleWorkspaceChanged`), so counting
          // it is how these suites tell the two refreshes apart.
          onRefresh: () => {
            refreshCalls.count += 1;
          },
        }),
      }),
      mountInto,
    );
  });
  await settleDrawer(mountInto);
}

/** Deferred commit + provider load. Polls instead of a fixed 40ms sleep: the
 *  sleep made this suite order-dependent (the header was sometimes not drawn
 *  yet, failing "the strip draws no second close control" about once per two
 *  full runs). Waits for the row BOTH chromes draw. */
export async function settleDrawer(mountInto: HTMLElement): Promise<void> {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    await act(async () => {
      await Bun.sleep(10);
    });
    if (mountInto.querySelector('button[aria-label="Close sidebar"]')) return;
  }
}

export function stripChips(mountInto: HTMLElement): (string | undefined)[] {
  return [...mountInto.querySelectorAll('[role="tablist"] [role="tab"]')].map((chip) =>
    chip.textContent?.trim(),
  );
}

/**
 * The dock's chip row, identified by what only it draws: a pressed chip that
 * names a VIEW. The session list's own filter chips ("All", "Running",
 * "Archived") are also `aria-pressed`, so a bare count would be measuring the
 * list rather than the chrome.
 */
export function dockChips(mountInto: HTMLElement): HTMLElement[] {
  return [...mountInto.querySelectorAll('[aria-pressed][aria-label]')].filter((chip) =>
    ['Sessions', 'Files', 'GIT', 'Search', 'Terminal'].some((name) =>
      chip.getAttribute('aria-label')?.startsWith(name),
    ),
  ) as HTMLElement[];
}
