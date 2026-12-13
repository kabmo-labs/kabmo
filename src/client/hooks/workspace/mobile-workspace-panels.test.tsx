/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's folder workspace entry: a press writes the folder's synthetic id
 * and opens the panel drawer, and a settled workspace id reopens the drawer
 * after a reload. A real session must do neither.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';

import {
  useMobileWorkspacePanels,
  type MobileWorkspacePanelsOptions,
} from '@/client/hooks/workspace/mobile-workspace-panels';
import type { MobileDrawerReveals } from '@/client/components/mobile/mobile-drawer-reveals';
import { resetSessionStateStore } from '@/shared/lib/workspace/session-state/store';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | undefined;
let open: ((folderId: number) => void) | null = null;

function drawers(count: { opened: number }): MobileDrawerReveals {
  return {
    right: 0,
    left: 0,
    openSessionDrawer: () => {},
    openRightDrawer: () => { count.opened += 1; },
    openNamedPanel: () => {},
    swipeHandlers: {
      onTouchStart: () => {},
      onTouchMove: () => {},
      onTouchEnd: () => {},
      onTouchCancel: () => {},
    },
    sessionScreen: { className: '' },
    rightScreen: { mounted: false, leaving: false, className: '' },
    consumeEdgeBack: () => false,
  };
}

function Probe(props: MobileWorkspacePanelsOptions) {
  open = useMobileWorkspacePanels(props);
  return null;
}

async function mount(options: MobileWorkspacePanelsOptions) {
  container = document.body.appendChild(document.createElement('div'));
  await act(async () => { render(h(Probe, options), container as HTMLElement); });
  await act(async () => {});
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

beforeEach(() => {
  resetSessionStateStore();
  open = null;
});

afterAll(() => {
  restoreDomGlobals();
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = undefined;
});

describe('useMobileWorkspacePanels', () => {
  test('a press writes the workspace id and opens the panel drawer', async () => {
    const count = { opened: 0 };
    let screen = 'main';
    let search = '';
    await mount({
      stateSessionId: 'real-1',
      drawers: drawers(count),
      setSearchParams: (next) => {
        const value = typeof next === 'function' ? next(new URLSearchParams()) : next;
        search = String(value);
      },
      setCurrentScreen: (next) => { screen = next; },
    });

    await act(async () => { open?.(7); });

    expect(search).toContain('sessionId=workspace-7');
    expect(search).toContain('folderId=7');
    expect(screen).toBe('right');
    expect(count.opened).toBe(0);
  });

  test('a repeat press on an already-settled workspace reveals the drawer', async () => {
    const count = { opened: 0 };
    await mount({
      stateSessionId: 'workspace-7',
      drawers: drawers(count),
      setSearchParams: () => {},
      setCurrentScreen: () => {},
    });
    // The mount effect is the reload/cold-restore path.
    expect(count.opened).toBe(1);

    await act(async () => { open?.(7); });
    expect(count.opened).toBe(2);
  });

  test('a real session opens nothing on mount', async () => {
    const count = { opened: 0 };
    await mount({
      stateSessionId: 'real-1',
      drawers: drawers(count),
      setSearchParams: () => {},
      setCurrentScreen: () => {},
    });
    expect(count.opened).toBe(0);
  });
});
