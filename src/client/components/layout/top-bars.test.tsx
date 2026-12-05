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
import { CONTROL_BOX_PX, railAlignedInset } from '@/client/lib/ui/control-plate';
import type { WorkspaceFolderData } from '@/shared/types';

const WORKSPACE: WorkspaceFolderData = {
  id: 1,
  name: 'kabmo',
  isExpanded: true,
  sessions: [],
  hasMore: false,
  totalSessions: 0,
};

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
  document.documentElement.removeAttribute('data-chrome');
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
      h(LeftBar, { showLeftPanel: true, chatHidden: false, onToggleLeftPanel: () => { toggles += 1; } }),
    );
    const bar = el.querySelector('[data-float-bar="app"]');
    // Open, the app name leads this bar above the dock — and marks the bar, so
    // floating chrome can start that card after the shell's window controls.
    expect(bar?.textContent).toContain('Kabmo');
    expect(bar?.hasAttribute('data-app-name')).toBe(true);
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
      h(LeftBar, { showLeftPanel: false, chatHidden: false, onToggleLeftPanel: () => { toggles += 1; } }),
    );
    const bar = el.querySelector('[data-float-bar="app"]');
    expect(bar?.textContent).not.toContain('Kabmo');
    // No name, no card offset: this bar is narrower than the shell's controls.
    expect(bar?.hasAttribute('data-app-name')).toBe(false);
    // No name, no card offset: this bar is narrower than the shell's controls.
    expect(bar?.hasAttribute('data-app-name')).toBe(false);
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

  test('the title leads with the workspace mark and its uppercase name', async () => {
    const el = await mount(h(SessionTitleBar, {
      sessionTitle: 'Fix auth flow',
      folder: WORKSPACE,
      sessionId: 'session-1',
      sidebarOpen: true,
      leftBarVisible: true,
      onExpandSidebar: () => {},
      rightSideHidden: false,
      onToggleRightSide: () => {},
    }));
    const title = el.querySelector('[data-session-title]');
    expect(title?.textContent).toMatch(/kabmo\s*\/\s*Fix auth flow/);
    // The project's glyph, in the one slot before the label.
    expect(title?.querySelectorAll('svg')).toHaveLength(1);
    const folderName = [...(title?.querySelectorAll('span') ?? [])].find((span) => span.textContent === 'kabmo');
    expect(folderName?.className).toContain('uppercase');
  });

  test('a custom workspace icon replaces the glyph', async () => {
    const el = await mount(h(SessionTitleBar, {
      sessionTitle: 'Fix auth flow',
      folder: { ...WORKSPACE, customIconUrl: 'https://example.test/icon.png' },
      sessionId: 'session-1',
      sidebarOpen: true,
      leftBarVisible: true,
      onExpandSidebar: () => {},
      rightSideHidden: false,
      onToggleRightSide: () => {},
    }));
    const title = el.querySelector('[data-session-title]');
    expect(title?.querySelector('img')?.getAttribute('src')).toBe('https://example.test/icon.png');
    expect(title?.querySelector('svg')).toBeNull();
  });

  test('without a workspace folder the title draws no separator', async () => {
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
    expect(title?.textContent).not.toContain('/');
  });

  test('a collapsed left column separates the app name from the folder and title', async () => {
    const el = await mount(h(SessionTitleBar, {
      sessionTitle: 'Fix auth flow',
      folder: WORKSPACE,
      sessionId: 'session-1',
      sidebarOpen: false,
      leftBarVisible: false,
      onExpandSidebar: () => {},
      rightSideHidden: false,
      onToggleRightSide: () => {},
    }));
    const bar = el.querySelector('[data-session-title]');
    expect(bar?.textContent).toMatch(/Kabmo\s*\/\s*kabmo\s*\/\s*Fix auth flow/);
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
    // The fallback control must sit on the rail's axis, not at a flat 4px:
    // otherwise the toggle jumps when the side is shown and the controls bar
    // (inset by the same rule) takes over.
    expect(toggle?.getAttribute('style')).toContain(`right: ${railAlignedInset(CONTROL_BOX_PX.desktop)}`);
    await act(async () => { toggle?.click(); });
    expect(toggles).toBe(1);
  });

  test('a floating shell leaves the hidden side’s toggle to its controls card', async () => {
    // The floating chrome moves the controls bar out of the collapsed column
    // and onto this row, so a fallback toggle here would be a second control
    // for one action.
    document.documentElement.setAttribute('data-chrome', 'floating');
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
    expect(bar?.querySelectorAll('button').length).toBe(0);
    expect(toggles).toBe(0);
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
    // The bar shares its right edge with the 44px activity rail below it, so
    // its last control is inset by half the difference — the same axis every
    // rail mark sits on.
    expect((bar as HTMLElement).style.paddingRight).toContain(railAlignedInset(CONTROL_BOX_PX.desktop));
  });
});
