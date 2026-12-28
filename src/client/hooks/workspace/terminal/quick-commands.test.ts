/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { primeKabmoSettings } from '@/shared/lib/settings/client';
import { SETTINGS_BLOB_KEY } from '@/shared/lib/settings/keys';
import { useTerminalQuickCommands } from '@/client/hooks/workspace/terminal/quick-commands';
import type { TerminalQuickCommand } from '@/shared/lib/workspace/terminal/quick-commands';

let container: HTMLElement | null = null;
const nativeFetch = globalThis.fetch;
const posts: Array<{ url: string; body: unknown }> = [];

let snapshot: TerminalQuickCommand[] = [];

function Harness() {
  const store = useTerminalQuickCommands();
  snapshot = store.commands;
  return h(
    'div',
    null,
    h('button', { 'data-add': '', onClick: () => { store.add({ label: ' deploy ', command: ' bun run deploy ' }); } }, 'add'),
    h('button', { 'data-bad-add': '', onClick: () => { store.add({ label: 'x', command: '  ' }); } }, 'bad-add'),
    h('button', { 'data-update': '', onClick: () => { store.update('qc-1', { label: 'logs', command: 'tail -f app.log' }); } }, 'update'),
    h('button', { 'data-remove': '', onClick: () => { store.remove('qc-1'); } }, 'remove'),
  );
}

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterAll(() => {
  globalThis.fetch = nativeFetch;
  restoreDomGlobals();
});

beforeEach(() => {
  posts.length = 0;
  globalThis.fetch = ((url: string, init?: RequestInit) => {
    posts.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    return Promise.resolve(new Response('{}', { status: 200 }));
  }) as typeof fetch;
  primeKabmoSettings({
    [SETTINGS_BLOB_KEY]: {
      terminalQuickCommands: [{ id: 'qc-1', label: 'deploy', command: 'bun run build' }],
    },
  });
  container = document.body.appendChild(document.createElement('div'));
  act(() => {
    render(h(Harness, null), container as HTMLElement);
  });
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
});

function click(selector: string) {
  const button = container?.querySelector(selector);
  button?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
}

describe('useTerminalQuickCommands', () => {
  test('reads the stored commands from the settings snapshot', () => {
    expect(snapshot).toEqual([{ id: 'qc-1', label: 'deploy', command: 'bun run build' }]);
  });

  test('add trims, updates state and writes the global settings blob', () => {
    act(() => click('button[data-add]'));
    expect(snapshot).toHaveLength(2);
    expect(snapshot[1]).toMatchObject({ label: 'deploy', command: 'bun run deploy' });
    expect(posts).toHaveLength(1);
    expect(posts[0]?.url).toBe('/api/settings');
    expect(posts[0]?.body).toEqual({
      [SETTINGS_BLOB_KEY]: { terminalQuickCommands: snapshot },
    });
  });

  test('an invalid draft leaves the list and storage untouched', () => {
    act(() => click('button[data-bad-add]'));
    expect(snapshot).toEqual([{ id: 'qc-1', label: 'deploy', command: 'bun run build' }]);
    expect(posts).toHaveLength(0);
  });

  test('update and remove persist the new list', () => {
    act(() => click('button[data-update]'));
    expect(snapshot).toEqual([{ id: 'qc-1', label: 'logs', command: 'tail -f app.log' }]);
    expect(posts).toHaveLength(1);

    act(() => click('button[data-remove]'));
    expect(snapshot).toEqual([]);
    expect(posts).toHaveLength(2);
    expect(posts[1]?.body).toEqual({
      [SETTINGS_BLOB_KEY]: { terminalQuickCommands: [] },
    });
  });
});
