/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which references the timeline is allowed to make clickable.
 *
 * The integration suite (`markdown-inline-file.test.tsx`) pins the chip; this
 * pins the answers the hook gives the marker — a directory path is stat'ed, a
 * bare name goes through the index, and an unanswerable probe (refusal, no
 * workspace) verifies NOTHING, because a clickable chip that opens a missing
 * file is the bug.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { forgetQuickOpenIndex } from '@/client/hooks/editor/quick-open';
import {
  forgetInlineFileVerdicts,
  probeInlineFileExists,
  useVerifiedInlineFiles,
} from '@/client/hooks/ui/verified-inline-files';
import { setPluginContext } from '@/client/lib/plugins/context';
import type { InlineFileReference } from '@/shared/lib/markdown/inline-file';

const DOM_GLOBALS = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement'] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
const nativeFetch = globalThis.fetch;

let win: Window;
let container: HTMLElement;
let requests: string[] = [];
let existing = new Set<string>();
let listed: string[] = [];
let failFetch = false;

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

function Harness({ references }: { references: readonly InlineFileReference[] }) {
  const verified = useVerifiedInlineFiles(references);
  return <span id="verified">{[...verified].sort().join(',')}</span>;
}

async function settle(): Promise<void> {
  await act(async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, 0);
    await promise;
  });
}

async function mount(references: InlineFileReference[], root: string | null): Promise<string> {
  container = document.createElement('div');
  document.body.appendChild(container);
  setPluginContext(null, root);
  act(() => render(<Harness references={references} />, container));
  await settle();
  return container.querySelector('#verified')?.textContent ?? '';
}

beforeAll(() => {
  win = new Window({ url: 'http://localhost' });
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    nativeGlobals[key] = target[key];
    target[key] = (win as unknown as Record<string, unknown>)[key];
  }
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input), 'http://localhost');
    requests.push(`${url.pathname}?${url.searchParams.toString()}`);
    if (failFetch) throw new Error('offline');
    if (url.pathname === '/api/fs/exists') {
      return jsonResponse({ exists: existing.has(url.searchParams.get('path') ?? ''), mtimeMs: null });
    }
    if (url.pathname === '/api/fs/list') {
      return jsonResponse({ files: listed.map((path) => ({ path })), truncated: false });
    }
    return jsonResponse({}, 404);
  }) as unknown as typeof globalThis.fetch;
});

afterAll(() => {
  const target = globalThis as unknown as Record<string, unknown>;
  for (const key of DOM_GLOBALS) {
    if (nativeGlobals[key] === undefined) delete target[key];
    else target[key] = nativeGlobals[key];
  }
  globalThis.fetch = nativeFetch;
});

afterEach(() => {
  render(null, container);
  container.remove();
  setPluginContext(null, null);
  forgetQuickOpenIndex();
  forgetInlineFileVerdicts();
  requests = [];
  existing = new Set();
  listed = [];
  failFetch = false;
});

describe('useVerifiedInlineFiles', () => {
  test('a directory path is verified by the exists route, a bare name by the index', async () => {
    existing = new Set(['src/a.ts']);
    listed = ['src/client/App.tsx'];
    const text = await mount([{ path: 'src/a.ts' }, { path: 'App.tsx' }], '/repo');
    expect(text).toBe('App.tsx,src/a.ts');
  });

  test('a path the workspace does not have is not verified', async () => {
    existing = new Set(['src/a.ts']);
    expect(await mount([{ path: 'src/gone.ts' }], '/repo')).toBe('');
  });

  test('the same path is asked about once', async () => {
    existing = new Set(['src/a.ts']);
    await mount([{ path: 'src/a.ts' }, { path: 'src/a.ts', line: 9 }], '/repo');
    expect(requests.filter((url) => url.startsWith('/api/fs/exists'))).toHaveLength(1);
  });

  test('a settled verdict is reused instead of stat-ing again', async () => {
    existing = new Set(['src/a.ts']);
    expect(await probeInlineFileExists('/repo', 'src/a.ts')).toBe(true);
    expect(await probeInlineFileExists('/repo', 'src/a.ts')).toBe(true);
    expect(requests.filter((url) => url.startsWith('/api/fs/exists'))).toHaveLength(1);
  });

  test('a failed probe verifies nothing', async () => {
    failFetch = true;
    expect(await mount([{ path: 'src/a.ts' }, { path: 'App.tsx' }], '/repo')).toBe('');
  });

  test('without a workspace nothing is asked and nothing is verified', async () => {
    existing = new Set(['src/a.ts']);
    expect(await mount([{ path: 'src/a.ts' }], null)).toBe('');
    expect(requests).toEqual([]);
  });

  test('a file created after the first check becomes clickable on focus', async () => {
    expect(await mount([{ path: 'src/new.ts' }], '/repo')).toBe('');
    existing = new Set(['src/new.ts']);
    await act(async () => {
      win.dispatchEvent(new win.Event('focus'));
      await Promise.resolve();
    });
    await settle();
    expect(container.querySelector('#verified')?.textContent).toBe('src/new.ts');
  });

  test('a workspace published after mount verifies the already-mounted message', async () => {
    existing = new Set(['src/a.ts']);
    container = document.createElement('div');
    document.body.appendChild(container);
    setPluginContext(null, null);
    act(() => render(<Harness references={[{ path: 'src/a.ts' }]} />, container));
    await settle();
    expect(container.querySelector('#verified')?.textContent).toBe('');

    await act(async () => {
      setPluginContext(null, '/repo');
      await Promise.resolve();
    });
    await settle();
    expect(container.querySelector('#verified')?.textContent).toBe('src/a.ts');
  });
});
