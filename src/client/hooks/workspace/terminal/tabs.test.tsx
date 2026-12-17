/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { useTerminal } from '@/client/hooks/workspace/terminal';
import { useTerminalTabs } from '@/client/hooks/workspace/terminal/tabs';
import { SessionStateContext } from '@/client/hooks/workspace/session-state/context';
import { hydrateSession, resetSessionStateStore } from '@/shared/lib/workspace/session-state/store';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | null = null;
const sockets: string[] = [];
let resets = 0;
const nativeWebSocket = globalThis.WebSocket;

class FakeWebSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  readyState = FakeWebSocket.OPEN;
  binaryType = 'arraybuffer';
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(url: string) {
    sockets.push(url);
  }
  send() {}
  close() {}
}

function Harness() {
  const tabs = useTerminalTabs({ visible: true });
  const terminal = useTerminal({
    visible: true,
    root: '/workspace',
    repo: '.',
    theme: 'light',
    onRestart: () => { resets += 1; },
  });
  return h('div', null,
    h('span', { 'data-status': terminal.status }, terminal.status),
    h('button', { 'data-add': '', onClick: tabs.addTab }, 'add'),
    h('button', { 'data-select-first': '', onClick: () => tabs.selectTab(tabs.tabs[0]!.id) }, 'first'),
    h('span', { 'data-tabs': '' }, tabs.tabs.map((tab) => tab.id).join(',')),
  );
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = FakeWebSocket;
});

afterAll(() => {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = nativeWebSocket;
  restoreDomGlobals();
});

beforeEach(() => {
  resetSessionStateStore();
  sockets.length = 0;
  resets = 0;
  hydrateSession('s1', {
    'terminal.id': 't-old',
    'terminal.tabs': [{ id: 't-old', name: '' }],
    'terminal.activeId': 't-old',
    'terminal.opened': true,
  });
  container = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
});

describe('terminal tabs hook', () => {
  test('a new tab reconnects to the new terminal id and resets the view', async () => {
    await act(async () => {
      render(
        h(SessionStateContext.Provider, { value: { sessionId: 's1', ready: true }, children: h(Harness, null) }),
        container as HTMLElement,
      );
    });
    expect(sockets.some((url) => url.endsWith('/api/terminal/t-old/ws'))).toBe(true);

    const add = container!.querySelector('button[data-add]') as HTMLButtonElement;
    await act(async () => { add.click(); });
    await act(async () => {});

    const newTab = (container!.querySelector('[data-tabs]')?.textContent ?? '').split(',').at(-1);
    expect(newTab).toBeTruthy();
    expect(sockets.some((url) => url.endsWith(`/api/terminal/${newTab}/ws`))).toBe(true);
    expect(resets).toBe(1);

    const first = container!.querySelector('button[data-select-first]') as HTMLButtonElement;
    await act(async () => { first.click(); });
    await act(async () => {});
    expect(sockets.at(-1)).toContain('/api/terminal/t-old/ws');
    expect(resets).toBe(2);
  });
});
