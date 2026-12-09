/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A hover preview is temporary even after interaction.
 *
 * Clicking a tab inside the peeked strip changes the strip (that is what the
 * click is for), but the strip's mirror must not reach the owner while the
 * column is closed: doing so opened the side for real, so leaving the panel no
 * longer hid it.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { Window } from 'happy-dom';
import { Group } from '@/client/components/layout/desktop-layout/resizer';
import { RightColumn } from '@/client/components/layout/desktop-layout/RightColumn';
import { SessionStateProvider } from '@/client/components/common/session-state-provider/index';
import type { PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';
import type { ResolvedPanel } from '@/client/components/workspace/plugin-panel/catalog';
import {
  getSessionState,
  getSessionValue,
  hydrateSession,
  resetSessionStateStore,
} from '@/shared/lib/workspace/session-state/store';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

const SESSION = 'right-preview-click';
const FILES = 'files';
const STATS = 'plugin:stats:rightPanel';

let container: HTMLElement;

const PEEK: PanelPeekHandle = {
  peek: null,
  intent: () => {},
  cancelIntent: () => {},
  hold: () => {},
  release: () => {},
  clear: () => {},
};

function panel(id: string, label: string, builtin: boolean): ResolvedPanel {
  return {
    id,
    side: 'right',
    title: `${label} — title`,
    label,
    name: builtin ? '' : 'Stats',
    builtin,
    requiresWorkspace: false,
    liveWhileHidden: false,
    minWidth: 200,
    defaultWidth: 420,
    defaultFraction: 0.3,
    render: () => h('div', { 'data-body': id }, `${label} body`),
  };
}

const CATALOG = [panel(FILES, 'Files', true), panel(STATS, 'Resources', false)];

function Harness({ onSelectPanel }: { onSelectPanel: (id: string) => void }) {
  return h(Group, {
    orientation: 'horizontal',
    children: h(RightColumn, {
      panelRef: { current: null },
      open: false,
      width: 0,
      minWidth: 0,
      maxWidth: 420,
      catalog: CATALOG,
      shownPanel: FILES,
      selectedPanel: FILES,
      activePanelFound: true,
      preview: STATS,
      hasActiveContext: false,
      refreshKey: 0,
      onRefresh: () => {},
      onOpenFile: () => {},
      onClose: () => {},
      navStyle: 'tabs',
      onSelectPanel,
      peek: PEEK,
    }),
  });
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  const target = globalThis as unknown as Record<string, unknown>;
  target.fetch = async (input: unknown) => {
    const sessionId = String(input).split('/sessions/')[1]?.split('/')[0] ?? 'x';
    return new Response(JSON.stringify({ sessionId, state: { ...(getSessionState(sessionId) ?? {}) } }), { status: 200 });
  };
});

afterAll(() => restoreDomGlobals());

beforeEach(() => {
  resetSessionStateStore();
  hydrateSession(SESSION, {
    'layout.rightPanelTabs': { tabs: [FILES, STATS], active: FILES, home: false },
    'layout.activeRightPanel': FILES,
    'layout.showRightPanel': false,
  });
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
});

async function drain(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await act(async () => {});
}

describe('interaction inside a tab peek', () => {
  test('selecting a tab does not open the column through the mirror', async () => {
    const selected: string[] = [];
    await act(async () => {
      render(h(SessionStateProvider, { sessionId: SESSION, children: h(Harness, { onSelectPanel: (id) => selected.push(id) }) }), container);
    });
    await drain();

    const tab = container.querySelector(`[data-panel-tab="${STATS}"]`) as HTMLElement | null;
    expect(tab).toBeTruthy();
    await act(async () => {
      tab?.querySelector('button')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }) as unknown as Event);
    });
    await drain();

    // The click DID change the strip; it just must not travel to the owner,
    // which would reveal the side and survive the pointer leaving.
    expect(getSessionValue<{ active: string }>(SESSION, 'layout.rightPanelTabs')?.active).toBe(STATS);
    expect(selected).toEqual([]);
    expect(getSessionValue<string>(SESSION, 'layout.activeRightPanel')).toBe(FILES);
  });
});
