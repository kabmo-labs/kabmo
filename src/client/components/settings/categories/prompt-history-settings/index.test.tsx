/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { PromptHistorySettings } from '@/client/components/settings/categories/prompt-history-settings';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement | null = null;
let dom: Window;
const nativeFetch = Bun.fetch;
const calls: Array<{ url: string; method: string }> = [];

beforeAll(() => {
  dom = new Window({ url: 'http://localhost' });
  installDomGlobals(dom);
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
  globalThis.fetch = nativeFetch;
  calls.length = 0;
});

afterAll(() => {
  restoreDomGlobals();
  globalThis.fetch = nativeFetch;
});

function mountWith(records: Array<{
  id: number;
  sessionId: string;
  text: string;
  createdAt: number;
  sessionTitle: string | null;
  workspaceName: string | null;
}>) {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ url, method });
    if (method === 'DELETE' && url.includes('all=1')) return Response.json({ ok: true, removed: records.length });
    if (method === 'DELETE') return Response.json({ ok: true });
    return Response.json({ records });
  }) as unknown as typeof fetch;
  container = document.body.appendChild(document.createElement('div'));
  act(() => render(h(PromptHistorySettings, null), container as HTMLElement));
}

async function settle() {
  for (let index = 0; index < 4; index += 1) await act(async () => {});
}

describe('PromptHistorySettings', () => {
  test('lists prompts, filters by text, deletes one and clears all', async () => {
    mountWith([
      { id: 1, sessionId: 's1', text: 'Fix the streaming parser', createdAt: 1_700_000_000_000, sessionTitle: 'Parser work', workspaceName: 'kabmo' },
      { id: 2, sessionId: 's2', text: 'Update the deploy docs', createdAt: 1_700_000_100_000, sessionTitle: null, workspaceName: 'docs' },
    ]);
    await settle();
    expect(calls[0]).toEqual({ url: '/api/chat/prompt-history?records=1', method: 'GET' });
    expect(container!.textContent).toContain('Fix the streaming parser');
    expect(container!.textContent).toContain('Parser work · kabmo');
    expect(container!.textContent).not.toContain('s1');

    const search = container!.querySelector('input[aria-label="Search prompt history"]') as HTMLInputElement;
    search.value = 'deploy';
    search.dispatchEvent(new dom.Event('input', { bubbles: true }) as unknown as Event);
    await settle();
    expect(container!.textContent).not.toContain('Fix the streaming parser');
    expect(container!.textContent).toContain('Update the deploy docs');
    expect(container!.textContent).toContain('Untitled session · docs');
    expect(container!.textContent).not.toContain('s2');

    const deleteButton = container!.querySelector('button[aria-label="Delete prompt"]') as HTMLButtonElement;
    await act(async () => { deleteButton.click(); });
    await settle();
    expect(calls.some((call) => call.method === 'DELETE' && call.url === '/api/chat/prompt-history?id=2')).toBe(true);
    expect(container!.textContent).toContain('No prompt matches.');

    search.value = '';
    search.dispatchEvent(new dom.Event('input', { bubbles: true }) as unknown as Event);
    await settle();
    const clear = [...container!.querySelectorAll('button')].find((button) => button.textContent === 'Clear all') as HTMLButtonElement;
    act(() => clear.click());
    const confirm = [...container!.querySelectorAll('button')].find((button) => button.textContent === 'Confirm clear all') as HTMLButtonElement;
    await act(async () => { confirm.click(); });
    await settle();
    expect(calls.some((call) => call.method === 'DELETE' && call.url === '/api/chat/prompt-history?all=1')).toBe(true);
    expect(container!.textContent).toContain('No prompts recorded yet.');
  });
});
