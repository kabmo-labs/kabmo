/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The shell's title-bar contract, evaluated against both shells and a browser.
 *
 * Two shells wrap this app, and they put their controls on OPPOSITE edges — or
 * nowhere at all. A single "inset" would have to say which edge it means at
 * every call site, and the cost of getting it wrong is a dead strip of window
 * with no control in it, which is exactly the macOS 76px bug stated in
 * `src/shared/lib/ui/titlebar.ts`.
 *
 * Three properties are load-bearing, and each fails silently:
 *
 * 1. macOS floats traffic lights over the page's LEFT edge, so the left inset is
 *    the shell's reported width and nothing is reserved on the right;
 * 2. Windows is borderless with no controls of its own — its webview is an HWND,
 *    so a host element cannot be painted over it — which is why the PAGE draws
 *    the three buttons there (`drawsWindowControls`), and why it reserves no
 *    inset on either edge;
 * 3. a BROWSER, or an older shell that injects no identity, gets the caller's
 *    own resolved padding (the PWA's Window Controls Overlay arithmetic).
 */

import { afterEach, describe, expect, test } from 'bun:test';

type Shell = {
  __kabmoCall?: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  __kabmoDesktop?: Record<string, unknown>;
  /** macOS and Linux post through this handler — the SAME name iOS uses. */
  webkit?: { messageHandlers?: { kabmo?: { postMessage: (message: unknown) => void } } };
};

const scope = () => globalThis as unknown as { window?: Shell };

async function titlebar() {
  return import('@/client/lib/desktop/titlebar');
}

function shell(identity: Record<string, unknown> | null) {
  // The WebKit handler is part of the REAL desktop shape, not test decoration:
  // macOS and Linux post over `window.webkit.messageHandlers.kabmo`, so a fixture
  // without it let a phone-first host check read every desktop shell as `ios` and
  // drop this inset — the wordmark was drawn under the traffic lights.
  const window: Shell = {
    __kabmoCall: async () => null,
    webkit: { messageHandlers: { kabmo: { postMessage: () => {} } } },
  };
  if (identity !== null) window.__kabmoDesktop = identity;
  scope().window = window;
}

const MACOS = { platform: 'macos', shellVersion: '0.1.0', overlayTitlebar: true, trafficLightInset: '5rem' };
const WINDOWS = { platform: 'windows', shellVersion: '0.1.0', overlayTitlebar: true, windowControls: true };

describe('shell title-bar contract', () => {
  afterEach(() => {
    delete scope().window;
  });

  test('a browser reserves nothing for a shell it is not in', async () => {
    scope().window = {};
    const bar = await titlebar();
    expect(bar.overlayTitlebar()).toBe(false);
    expect(bar.dragRegionProps()).toEqual({});
    expect(bar.titlebarInsetLeft('1rem')).toBe('1rem');
    // The floating card asks for the width itself; a browser's answer is the
    // PWA's own overlay arithmetic, which reads `0px` where WCO is inactive.
    expect(bar.shellTrafficInsetLeft()).toBe('env(titlebar-area-x, 0px)');
    expect(bar.hasLeftWindowControls()).toBe(false);
    expect(bar.drawsWindowControls()).toBe(false);
  });

  test('macOS reserves the traffic lights on the left and draws no controls', async () => {
    shell(MACOS);
    const bar = await titlebar();
    expect(bar.dragRegionProps()).toEqual({ 'data-drag-region': '' });
    expect(bar.titlebarInsetLeft('1rem')).toBe('5rem');
    expect(bar.shellTrafficInsetLeft()).toBe('5rem');
    expect(bar.hasLeftWindowControls()).toBe(true);
    // The system owns the traffic lights: a page-drawn set would be a second one.
    expect(bar.drawsWindowControls()).toBe(false);
  });

  test('Windows reserves nothing and draws the three buttons itself', async () => {
    shell(WINDOWS);
    const bar = await titlebar();
    expect(bar.dragRegionProps()).toEqual({ 'data-drag-region': '' });
    // Nothing floats over the page on a borderless Windows window.
    expect(bar.titlebarInsetLeft('1rem')).toBe('1rem');
    expect(bar.shellTrafficInsetLeft()).toBe('env(titlebar-area-x, 0px)');
    expect(bar.hasLeftWindowControls()).toBe(false);
    expect(bar.drawsWindowControls()).toBe(true);
  });

  /** An older shell injects no identity at all; nothing may be invented. */
  test('a shell that reports no identity keeps the resolved padding', async () => {
    shell(null);
    const bar = await titlebar();
    expect(bar.overlayTitlebar()).toBe(true);
    expect(bar.titlebarInsetLeft('1rem')).toBe('1rem');
    expect(bar.shellTrafficInsetLeft()).toBe('env(titlebar-area-x, 0px)');
    expect(bar.hasLeftWindowControls()).toBe(false);
    expect(bar.drawsWindowControls()).toBe(false);
  });

  /**
   * The rail's way back moves to the title row ONLY when the shell's own
   * controls are in its corner: the rail is 44px and macOS reserves 76px, so a
   * toggle in the bar is drawn under the buttons and cannot be clicked.
   */
  test('a closed rail hands its toggle to the title only under native left controls', async () => {
    shell(MACOS);
    const bar = await titlebar();
    expect(bar.railToggleBelongsToTitle(true)).toBe(true);
    // An open column keeps the toggle in its own bar.
    expect(bar.railToggleBelongsToTitle(false)).toBe(false);
    // A browser has no controls to avoid and its layout must not move.
    scope().window = {};
    expect(bar.railToggleBelongsToTitle(true)).toBe(false);
  });

  /** A shell that draws its own native bar must not mark a drag region. */
  test('overlayTitlebar false marks no drag region and no controls', async () => {
    shell({ platform: 'windows', shellVersion: '0.1.0', overlayTitlebar: false, windowControls: true });
    const bar = await titlebar();
    expect(bar.overlayTitlebar()).toBe(false);
    expect(bar.dragRegionProps()).toEqual({});
    // The native bar owns the buttons when it is visible.
    expect(bar.hasLeftWindowControls()).toBe(false);
    expect(bar.drawsWindowControls()).toBe(false);
  });
});

/**
 * The row the macOS shell centres its traffic lights in.
 *
 * Two chrome styles put that row in two places, and the page is the side that
 * measures it: the flat bar starts at the window edge and clears the controls
 * with `5rem` of padding, while the floating app-name card starts one gutter in
 * and one gutter down. The values below are the live page at 1280×860 with that
 * inset — the difference is what the shell cannot know on its own.
 */
describe('the native traffic-light slot', () => {
  afterEach(() => {
    delete scope().window;
  });

  test('the floating chrome centres against the app-name card', async () => {
    shell(MACOS);
    const bar = await titlebar();
    // The card's own left edge is the boundary, not the wordmark inside it: its
    // 14px padding belongs to the card.
    expect(bar.titlebarSlot(true, { top: 5, height: 40, left: 85 }, 100)).toEqual({
      top: 5,
      height: 40,
      right: 85,
    });
  });

  test('the flat chrome centres against the wordmark content', async () => {
    shell(MACOS);
    const bar = await titlebar();
    // This bar spans the whole column, so its left edge is the window's; the
    // content starts at the wordmark's `padding-left`.
    expect(bar.titlebarSlot(false, { top: 0, height: 40, left: 0 }, 80)).toEqual({
      top: 0,
      height: 40,
      right: 80,
    });
  });

  test('only a macOS shell with a real row is told', async () => {
    const calls: Array<{ method: string; params?: Record<string, unknown> }> = [];
    const call = async (method: string, params?: Record<string, unknown>) => {
      calls.push({ method, ...(params ? { params } : {}) });
      return null;
    };
    const identity = (value: Record<string, unknown> | null) => {
      const window: Shell = {
        __kabmoCall: call,
        webkit: { messageHandlers: { kabmo: { postMessage: () => {} } } },
      };
      if (value !== null) window.__kabmoDesktop = value;
      scope().window = window;
    };
    // No wordmark: the floating boundary is the card's own edge, so the content
    // measurement is not involved here.
    const row = (height: number) =>
      ({
        getBoundingClientRect: () => ({ top: 5, left: 85, height }),
        querySelector: () => null,
      }) as unknown as HTMLElement;

    const bar = await titlebar();
    // A browser has no bridge, and a hidden row has nothing to centre on.
    scope().window = {};
    bar.reportTitlebarSlot(row(40), true);
    identity(MACOS);
    bar.reportTitlebarSlot(row(0), true);
    expect(calls).toEqual([]);

    bar.reportTitlebarSlot(row(40), true);
    expect(calls).toEqual([{ method: 'titlebar_metrics', params: { top: 5, height: 40, right: 85 } }]);

    // Windows keeps its own caption buttons on the right; the command is macOS.
    identity(WINDOWS);
    bar.reportTitlebarSlot(row(40), true);
    expect(calls).toHaveLength(1);
  });
});
