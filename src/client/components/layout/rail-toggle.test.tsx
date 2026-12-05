/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The closed rail's expand toggle, moved out from under a native shell's own
 * window controls.
 *
 * The rail is 44px wide; macOS reserves 76px for its traffic lights, so the
 * bar's toggle was painted UNDER the close/minimise/maximise buttons and could
 * not be clicked. The takeover is asserted on the rendered tree because the
 * failure is a missing control in a state a stylesheet cannot fix:
 *
 * - the BAR becomes an invisible slot, so the card below keeps its line;
 * - the TITLE row draws the toggle at its leading edge (the app-name position);
 * - a hidden chat keeps the BAR's toggle, because that title row is collapsed
 *   with the chat and a control there would be invisible.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import type { ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { LeftBar } from '@/client/components/layout/left-bar';
import { SessionTitleBar } from '@/client/components/layout/session-title-bar';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { primeAuthState } from '@/client/hooks/ui/auth';

let container: HTMLElement;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  primeKabmoSettings({});
  primeAuthState(true, false);
  // The REAL macOS shell shape: the traffic lights are 76px wide and float over
  // the page. An identity is what tells the layout to move the control.
  window.__kabmoDesktop = { platform: 'macos', shellVersion: '0.1.0', overlayTitlebar: true, trafficLightInset: '5rem' };
  // The floating chrome is what gives the invisible bar slot its height.
  document.documentElement.setAttribute('data-chrome', 'floating');
  window.__kabmoCall = async () => null;
  window.webkit = { messageHandlers: { kabmo: { postMessage: () => {} } } };
});

afterAll(() => {
  restoreDomGlobals();
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
});

async function mount(node: ComponentChildren) {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(node, container);
  });
  for (let i = 0; i < 4; i += 1) await act(async () => {});
  return container;
}

function expandToggle(root: Element) {
  return [...root.querySelectorAll('button')].find((button) =>
    /Expand Sidebar/.test(button.getAttribute('aria-label') ?? ''),
  );
}

describe('closed rail under native window controls', () => {
  test('the bar becomes an empty slot, not a control under the shell buttons', async () => {
    const el = await mount(
      h(LeftBar, { showLeftPanel: false, chatHidden: false, onToggleLeftPanel: () => {} }),
    );
    expect(el.querySelector('[data-float-bar="app"]')).toBeNull();
    expect(el.querySelector('[data-float-bar="slot"]')).toBeTruthy();
  });

  test('a hidden chat keeps the toggle in the bar', async () => {
    const el = await mount(
      h(LeftBar, { showLeftPanel: false, chatHidden: true, onToggleLeftPanel: () => {} }),
    );
    const bar = el.querySelector('[data-float-bar="app"]');
    expect(bar).toBeTruthy();
    expect(expandToggle(bar!)).toBeDefined();
  });

  test('the title row draws the control at its leading edge', async () => {
    let expanded = 0;
    const el = await mount(
      h(SessionTitleBar, {
        sessionTitle: 'Fix auth flow',
        sessionId: 'session-1',
        sidebarOpen: false,
        leftBarVisible: true,
        onExpandSidebar: () => { expanded += 1; },
        rightSideHidden: false,
        onToggleRightSide: () => {},
      }),
    );
    const bar = el.querySelector('[data-session-title]');
    const toggle = expandToggle(bar!);
    expect(toggle).toBeDefined();
    // The row already starts after the rail, so it keeps its own `pl-6` — the
    // app-name position — instead of re-applying the shell's inset.
    expect(bar?.hasAttribute('style')).toBe(false);
    await act(async () => { toggle?.click(); });
    expect(expanded).toBe(1);
  });
});
