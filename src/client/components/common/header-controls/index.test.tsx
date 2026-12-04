/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The navbar's control ORDER, on both layouts.
 *
 * The two headers are separate components, so the order was written twice and
 * drifted: the phone drew reload → context → sign out → panel while the desktop
 * drew plugin slots → install → reload → sign out → editor → context → panel.
 * A user switching layouts had to re-find every control. The order now lives in
 * one component, and this suite asserts the RENDERED sequence — a table in a
 * module would pass while a call site rendered something else.
 *
 * Install is made visible by dispatching the real `beforeinstallprompt` event;
 * the sign-out control by priming the auth store with an enabled instance, the
 * same way the bootstrap does. Everything else is rendered from the real
 * components against a real realtime server, so the plugin slot is a genuine
 * registration rather than a stub.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { definePluginApp } from '@kabmo-labs/kabmo-sdk/app';
import { HeaderControlsHarness } from '@/test-support/header-controls-harness';
import { SessionStateProvider } from '@/client/components/common/session-state-provider/index';
import { registerPluginBundle, resetPluginSlots } from '@/client/lib/plugins/slots';
import { primeAuthState } from '@/client/hooks/ui/auth';
import { resetRealtimeClient } from '@/shared/lib/realtime/client';
import { invalidateModelsCache } from '@/shared/lib/models/client';
import { sessionTelemetryTopic, TOPIC_PANELS } from '@/shared/lib/realtime/protocol';
import type { PanelRegistryPayload } from '@/shared/types';
import type { SessionContextTelemetry } from '@kabmo-labs/kabmo-app-contracts/context';
import { startRealtimeTestServer, type RealtimeTestServer } from '@/test-support/realtime-server';
import { installDomGlobals, pristineWebSocket, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { TopicResolver } from '@/server/lib/realtime/hub.server';

const SESSION = 'session-header-order';
const nativeFetch = Bun.fetch;
const Noop = () => null;

let container: HTMLElement;
let server: RealtimeTestServer;

/** A registry payload naming one installed plugin, so its header slot renders. */
const PANELS: PanelRegistryPayload = {
  panels: [{ pluginId: 'demo', name: 'Demo', version: '1.0.0', appUrl: '/api/panels/bundle/demo.js' }],
  marketplaces: [],
  errors: [],
  plugins: [{ pluginId: 'demo', name: 'Demo', version: '1.0.0', isPackage: true, built: true, enabled: true, bundled: false, origin: 'local', gitOrigin: null }],
  catalog: [],
  disabledPanels: [],
  gitStatus: {},
  autoUpdate: false,
  syncBlocked: {},
  registries: [],
};

function telemetry(): SessionContextTelemetry {
  return {
    sessionId: SESSION,
    sessionTitle: 'Header',
    modelId: 'kenari/deepseek-v4-1-flash',
    modelName: 'deepseek-v4-1-flash',
    timestamp: 'today',
    contextUsed: 12_000,
    contextLimit: 100_000,
    contextPercent: 12,
    messagesCount: 3,
    userCount: 1,
    assistantCount: 2,
    totalCost: 0.01,
    costFormatted: '$0.01',
    cacheHitAverage: 90,
    lastMessage: { input: 10, output: 4, reasoning: 0, cacheRead: 2, cacheWrite: 0, cacheHitPercent: 16.6 },
    distribution: { userTokens: 1, userPercent: 25, assistantTokens: 1, assistantPercent: 25, toolTokens: 1, toolPercent: 25, otherTokens: 1, otherPercent: 25 },
    rawMessages: [],
  };
}

beforeEach(async () => {
  // `/api/models` is cached in module state shared by the whole process.
  invalidateModelsCache();
  const panels: TopicResolver = async () => PANELS;
  const telemetryTopic: TopicResolver = async () => telemetry();
  server = await startRealtimeTestServer(new Map<string, TopicResolver>([
    [TOPIC_PANELS, panels],
    [sessionTelemetryTopic(SESSION), telemetryTopic],
  ]));
  installDomGlobals(new Window({ url: `http://127.0.0.1:${server.port}` }));
  const target = globalThis as unknown as Record<string, unknown>;
  target.WebSocket = pristineWebSocket;
  target.fetch = async (input: unknown) => {
    const json = (body: unknown) => new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
    const url = String(input);
    if (url.includes('/api/sessions/')) return json({ state: {} });
    if (url.includes('/api/telemetry/context')) return json({ telemetry: telemetry() });
    if (url.includes('/api/models')) return json({ modelList: [], connectedProviders: [] });
    return json({});
  };

  resetPluginSlots();
  // The plugin's real registration path: the navbar reads the SLOT store, so a
  // stubbed entry would prove nothing about where the slot lands in the row.
  registerPluginBundle('demo', {
    default: definePluginApp((app) => app.headerPanel({ id: 'h', title: 'Demo Stats', component: Noop })),
  });
  // The sign-out control only exists on a password-protected instance.
  primeAuthState(true, true);
});

afterEach(() => {
  if (container) {
    render(null, container);
    container.remove();
  }
  resetPluginSlots();
  resetRealtimeClient();
  server?.stop();
  (globalThis as unknown as Record<string, unknown>).fetch = nativeFetch;
});

afterAll(() => {
  restoreDomGlobals();
});

/** Let Preact's passive effects and the topic snapshots settle. */
async function settle(): Promise<void> {
  await server.waitForTopic(TOPIC_PANELS, (value) => value !== null);
  await server.waitForTopic(sessionTelemetryTopic(SESSION), (value) => value !== null);
  for (let i = 0; i < 10; i += 1) await act(async () => {});
}

/**
 * Every control in the cluster, in DOM order, by its accessible name.
 *
 * A plugin entry with no dropdown is a static READOUT — deliberately not a
 * `<button>` — so the walk collects titled elements too, or the plugin slot
 * would be invisible to an order assertion. The chord suffix a tooltip carries
 * (`Toggle Editor Layout (Ctrl+J)`) is stripped: it is the platform's spelling
 * of the shortcut, not part of the control's identity.
 */
function controlNames(root: ParentNode = container): string[] {
  const seen = new Set<Element>();
  const names: string[] = [];
  for (const element of root.querySelectorAll('button, [title]')) {
    if (seen.has(element)) continue;
    seen.add(element);
    const label = element.getAttribute('aria-label') ?? element.getAttribute('title') ?? '';
    names.push(label.replace(/ \([^)]*\)$/, ''));
  }
  return names;
}

/**
 * Mount the cluster at a chosen viewport width.
 *
 * The width is load-bearing since the phone folds two controls into `⋯` only
 * while the row cannot hold them (`MOBILE_FULL_ROW_PX`), so a case that does
 * not say where it is mounted is asserting a layout nobody chose. happy-dom
 * resolves `matchMedia` against `innerWidth`, so setting it is the same signal
 * a real resize raises.
 */
async function mount(
  layout: 'desktop' | 'mobile',
  props: { width?: number; hidden?: string[]; showRightPanel?: boolean; split?: boolean } = {},
): Promise<void> {
  // happy-dom resolves `matchMedia` against `innerWidth`, so writing it is the
  // same signal a real resize raises.
  Object.defineProperty(window, 'innerWidth', {
    value: props.width ?? 1024,
    configurable: true,
    writable: true,
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(
      h(SessionStateProvider, {
        sessionId: SESSION,
        children: h(HeaderControlsHarness, {
          layout,
          sessionId: SESSION,
          showRightPanel: props.showRightPanel ?? layout === 'desktop',
          onToggleRightPanel: () => {},
          ...(props.hidden ? { hidden: props.hidden } : {}),
          ...(props.split ? { split: props.split } : {}),
        }),
      }),
      container,
    );
  });
  await settle();
  // Install is only drawn while the browser offers a prompt; dispatching the
  // real event is what a browser does, and it is the only way to see the slot.
  if (layout === 'desktop') {
    const prompt = new Event('beforeinstallprompt') as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    prompt.prompt = async () => {};
    prompt.userChoice = Promise.resolve({ outcome: 'dismissed' });
    await act(async () => {
      window.dispatchEvent(prompt);
    });
  }
}

describe('HeaderControls', () => {
  test('desktop draws install, plugin slots, reload, context, lock, right side', async () => {
    await mount('desktop');

    expect(controlNames()).toEqual([
      'Install Kabmo',
      'Demo Stats',
      'Reload page',
      'Context usage',
      'Sign out',
      'Toggle Right Side',
    ]);
  });

  test('the split controls bar leads with readouts and ends on the right-side toggle', async () => {
    // The desktop controls bar spans the right column, so it has two edges.
    // Readouts and selectors take the left edge; page actions take the right,
    // where the toggle keeps the activity rail's axis.
    await mount('desktop', { split: true });

    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('justify-between');
    const groups = [...root.children] as HTMLElement[];
    expect(groups).toHaveLength(2);
    expect(controlNames(groups[0])).toEqual(['Context usage', 'Demo Stats', 'Install Kabmo']);
    expect(controlNames(groups[1])).toEqual(['Reload page', 'Sign out', 'Toggle Right Side']);
  });

  test('a native shell leads the right group with the server selector', async () => {
    // A desktop shell is the only place the server selector exists; it sits
    // beside the page actions, immediately before reload — not in the readout
    // group, where it would push the left edge's first control aside.
    const shell = window as unknown as { __kabmoCall?: (...args: unknown[]) => Promise<unknown> };
    shell.__kabmoCall = async () => null;
    try {
      await mount('desktop', { split: true });
      const root = container.firstElementChild as HTMLElement;
      const groups = [...root.children] as HTMLElement[];
      expect(controlNames(groups[1])).toEqual([
        'Servers',
        'Reload page',
        'Sign out',
        'Toggle Right Side',
      ]);
    } finally {
      delete shell.__kabmoCall;
    }
  });


  test('the right side toggle keeps one glyph whether open or hidden', async () => {
    // A toggle cannot flip an arrow under the cursor: same panel mark in both
    // states, and `aria-pressed` names the state it is in.
    const button = () => container.querySelector('button[aria-label^="Toggle Right Side"]');
    const glyph = () => button()?.querySelector('svg')?.getAttribute('class') ?? '';
    await mount('desktop', { showRightPanel: true });
    const open = glyph();
    expect(open).not.toContain('lucide-panel-right-close');
    render(null, container);
    container.remove();
    await mount('desktop', { showRightPanel: false });
    expect(glyph()).toBe(open);
    expect(button()?.getAttribute('aria-pressed')).toBe('false');
  });

  test('a hidden control leaves the row', async () => {
    await mount('desktop', { hidden: ['reload', 'context'] });

    // The menu is the way back, so the control is absent from the row rather
    // than disabled — the same rule the activity rail's menu follows.
    expect(controlNames()).toEqual([
      'Install Kabmo',
      'Demo Stats',
      'Sign out',
      'Toggle Right Side',
    ]);
  });

  test('a narrow phone draws the row, minus the desktop-only pair', async () => {
    await mount('mobile', { width: 390 });

    // Install is desktop-only by decision: a phone's browser never fires the
    // prompt (iOS has its own guide), so the control is not part of the phone's
    // row. The editor column does not exist on the phone at all.
    //
    // At 390px reload and sign-out are rows of the `⋯` menu rather than
    // standing in the row: that is what pays for the wordmark and the session
    // title (see `HeaderControls`' own doc).
    expect(controlNames()).toEqual([
      'Demo Stats',
      'Context usage',
      'Open Right Panel',
      'More actions',
    ]);
  });

  test('a narrow phone folds reload and sign-out into the ⋯ menu', async () => {
    await mount('mobile', { width: 360 });

    // Below `MOBILE_FULL_ROW_PX` the row cannot hold them beside a full-width
    // picker, so they are rows of the `⋯` menu instead.
    expect(controlNames()).toEqual([
      'Demo Stats',
      'Context usage',
      'Open Right Panel',
      'More actions',
    ]);
  });

  test('a phone wide enough for the whole row draws every control, no menu', async () => {
    // 500px is past both thresholds (400 open, 436 with the lock), so nothing
    // is folded: the fold is a width, not a device class.
    await mount('mobile', { width: 500 });

    expect(controlNames()).toEqual([
      'Demo Stats',
      'Reload page',
      'Context usage',
      'Sign out',
      'Open Right Panel',
    ]);
  });

  test('the shared controls sit in the same relative order on both layouts', async () => {
    await mount('desktop');
    const desktop = controlNames();
    render(null, container);
    container.remove();

    await mount('mobile', { width: 500 });
    const mobile = controlNames();

    // Context before the panel on both — the two controls a user presses while
    // reading a run.
    expect(desktop.indexOf('Context usage')).toBeLessThan(desktop.indexOf('Toggle Right Side'));
    expect(mobile.indexOf('Context usage')).toBeLessThan(mobile.indexOf('Open Right Panel'));
  });
});
