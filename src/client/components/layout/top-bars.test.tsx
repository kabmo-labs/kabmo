/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The three top bars are separate surfaces over three DIFFERENT columns:
 *
 *   APP bar      → the left panel's width
 *   TITLE bar    → the chat timeline's width
 *   CONTROLS bar → the right panel's width
 *
 * The bug this pins is the old shared header: the title and the control
 * cluster sat in one row, so the cluster decided how much of the title
 * survived, and there was no bar that could be "as wide as the chat". Each
 * component is the whole bar here, and each carries its own marker.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import { LeftBar } from '@/client/components/layout/left-bar';
import { SessionTitleBar } from '@/client/components/layout/session-title-bar';
import { ControlsBar } from '@/client/components/layout/controls-bar';
import { SessionStateProvider } from '@/client/components/common/session-state-provider/index';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { primeAuthState } from '@/client/hooks/ui/auth';

let container: HTMLElement;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  primeKabmoSettings({});
  primeAuthState(true, false);
  globalThis.fetch = Object.assign(
    async () =>
      new Response(
        JSON.stringify({
          sessionId: 'session-1',
          state: {},
          panels: [],
          marketplaces: [],
          errors: [],
          plugins: [],
          catalog: [],
          disabledPanels: [],
          gitStatus: {},
          autoUpdate: false,
          syncBlocked: {},
          registries: [],
          ready: true,
        }),
        { status: 200 },
      ),
    { preconnect: async () => {} },
  );
});

afterAll(() => {
  restoreDomGlobals();
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
});

async function mount(node: any) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(node, container);
  });
  for (let i = 0; i < 4; i += 1) await act(async () => {});
  return container;
}

describe('top bars', () => {
  test('the left bar carries the sidebar toggle', async () => {
    let toggles = 0;
    const el = await mount(
      h(LeftBar, { showLeftPanel: true, onToggleLeftPanel: () => { toggles += 1; } }),
    );
    const bar = el.querySelector('[data-float-bar="app"]');
    // Open, the app name leads this bar above the dock.
    expect(bar?.textContent).toContain('Kabmo');
    const toggle = [...(bar?.querySelectorAll('button') ?? [])].find((button) =>
      /Collapse Sidebar/.test(button.getAttribute('aria-label') ?? ''),
    );
    expect(toggle).toBeDefined();
    await act(async () => { toggle?.click(); });
    expect(toggles).toBe(1);
  });

  test('a collapsed left bar keeps the toggle but drops the app name', async () => {
    let toggles = 0;
    const el = await mount(
      h(LeftBar, { showLeftPanel: false, onToggleLeftPanel: () => { toggles += 1; } }),
    );
    const bar = el.querySelector('[data-float-bar="app"]');
    expect(bar?.textContent).not.toContain('Kabmo');
    const toggle = [...(bar?.querySelectorAll('button') ?? [])].find((button) =>
      /Expand Sidebar/.test(button.getAttribute('aria-label') ?? ''),
    );
    expect(toggle).toBeDefined();
    await act(async () => { toggle?.click(); });
    expect(toggles).toBe(1);
  });

  test('the title bar is its own card, and the controls are not in it', async () => {
    const el = await mount(h(SessionTitleBar, {
      sessionTitle: 'Fix auth flow',
      sessionId: 'session-1',
      sidebarOpen: true,
      leftBarVisible: true,
      onExpandSidebar: () => {},
      rightSideHidden: false,
      onToggleRightSide: () => {},
    }));
    const title = el.querySelector('[data-session-title]');
    // The left panel is open, so the app name stays in its own bar.
    expect(title?.textContent).not.toContain('Kabmo');
    expect(title?.textContent).toContain('Fix auth flow');
    expect(el.querySelector('[data-float-bar="controls"]')).toBeNull();
  });

  test('a collapsed left column hands the expand control to the title bar', async () => {
    let expanded = 0;
    const el = await mount(
      h(SessionTitleBar, {
        sessionTitle: 'Fix auth flow',
        sessionId: 'session-1',
        sidebarOpen: false,
        leftBarVisible: false,
        onExpandSidebar: () => { expanded += 1; },
        rightSideHidden: false,
        onToggleRightSide: () => {},
      }),
    );
    const bar = el.querySelector('[data-session-title]');
    const toggle = [...(bar?.querySelectorAll('button') ?? [])].find((button) =>
      /Expand Sidebar/.test(button.getAttribute('aria-label') ?? ''),
    );
    expect(toggle).toBeDefined();
    await act(async () => { toggle?.click(); });
    expect(expanded).toBe(1);
  });

  test('a rail-only left column keeps its toggle in the left bar, not the title', async () => {
    const el = await mount(
      h(SessionTitleBar, {
        sessionTitle: 'Fix auth flow',
        sessionId: 'session-1',
        sidebarOpen: false,
        leftBarVisible: true,
        onExpandSidebar: () => {},
        rightSideHidden: false,
        onToggleRightSide: () => {},
      }),
    );
    const bar = el.querySelector('[data-session-title]');
    // The left panel is hidden, so the app name lives beside the title here.
    expect(bar?.textContent).toContain('Kabmo');
    expect(
      [...(bar?.querySelectorAll('button') ?? [])].some((button) =>
        /Expand Sidebar/.test(button.getAttribute('aria-label') ?? ''),
      ),
    ).toBe(false);
  });

  test('an open left column draws no expand control in the title bar', async () => {
    const el = await mount(
      h(SessionTitleBar, {
        sessionTitle: 'Fix auth flow',
        sessionId: 'session-1',
        sidebarOpen: true,
        leftBarVisible: true,
        onExpandSidebar: () => {},
        rightSideHidden: false,
        onToggleRightSide: () => {},
      }),
    );
    const bar = el.querySelector('[data-session-title]');
    expect(bar?.textContent).not.toContain('Kabmo');
    expect(
      [...(bar?.querySelectorAll('button') ?? [])].some((button) =>
        /Expand Sidebar/.test(button.getAttribute('aria-label') ?? ''),
      ),
    ).toBe(false);
  });

  test('a hidden right side hands its toggle to the title bar', async () => {
    let toggles = 0;
    const el = await mount(
      h(SessionTitleBar, {
        sessionTitle: 'Fix auth flow',
        sessionId: 'session-1',
        sidebarOpen: true,
        leftBarVisible: true,
        onExpandSidebar: () => {},
        rightSideHidden: true,
        onToggleRightSide: () => { toggles += 1; },
      }),
    );
    const bar = el.querySelector('[data-session-title]');
    const toggle = [...(bar?.querySelectorAll('button') ?? [])].find((button) =>
      /Show Right Side/.test(button.getAttribute('aria-label') ?? ''),
    );
    expect(toggle).toBeDefined();
    await act(async () => { toggle?.click(); });
    expect(toggles).toBe(1);
  });

  test('the controls bar is its own card', async () => {
    const el = await mount(
      h(SessionStateProvider, {
        sessionId: 'session-1',
        children: h(ControlsBar, { sessionId: 'session-1', showRightSide: true, onToggleRightSide: () => {} }),
      }),
    );
    const bar = el.querySelector('[data-float-bar="controls"]');
    expect(bar).toBeTruthy();
    expect(bar?.textContent).not.toContain('Fix auth flow');
  });
});
