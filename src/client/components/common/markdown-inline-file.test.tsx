/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The chip the reader actually clicks.
 *
 * The detector and the opener are tested on their own; this pins the wiring
 * between them — that the chat pipeline marks a span only after the workspace
 * confirms its file, that a click (and Enter) reaches the editor, that a
 * finished text selection does not open a tab, and that a document preview
 * keeps its own link rule instead of getting the chat one.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { MarkdownRenderer } from '@/client/components/common/MarkdownRenderer';
import { forgetQuickOpenIndex } from '@/client/hooks/editor/quick-open';
import { forgetInlineFileVerdicts } from '@/client/hooks/ui/verified-inline-files';
import { setPluginContext } from '@/client/lib/plugins/context';

const DOM_GLOBALS = [
  'window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement',
  'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'MutationObserver',
] as const;
const nativeGlobals: Partial<Record<(typeof DOM_GLOBALS)[number], unknown>> = {};
const nativeFetch = globalThis.fetch;

let win: Window;
let opened: Array<{ path: string; root?: string }> = [];
let container: HTMLElement;
/** Paths the stubbed `/api/fs/exists` reports as present. */
let existing = new Set<string>();
/** Rows the stubbed `/api/fs/list` answers, for bare-name resolution. */
let listed: string[] = [];

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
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
    if (url.pathname === '/api/fs/exists') {
      const path = url.searchParams.get('path') ?? '';
      return jsonResponse({ exists: existing.has(path), mtimeMs: null });
    }
    if (url.pathname === '/api/fs/list') {
      return jsonResponse({ files: listed.map((path) => ({ path })), truncated: false });
    }
    return jsonResponse({ error: 'not found' }, 404);
  }) as unknown as typeof globalThis.fetch;
  win.addEventListener('omp:open-file', (event) => {
    opened.push((event as unknown as CustomEvent<{ path: string; root?: string }>).detail);
  });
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
  opened = [];
  existing = new Set();
  listed = [];
  forgetQuickOpenIndex();
  forgetInlineFileVerdicts();
  setPluginContext(null, null);
});

/** Let the renderer's verification requests settle, then repaint. */
async function settle(): Promise<void> {
  await act(async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    setTimeout(resolve, 0);
    await promise;
  });
}

async function mount(
  content: string,
  options: { document?: boolean; sessionId?: string } = {},
): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  setPluginContext(options.sessionId ?? null, '/repo');
  act(() => {
    render(
      <MarkdownRenderer
        content={content}
        sessionId={options.sessionId}
        document={options.document}
        {...(options.document ? { scope: { path: 'README.md', root: '/repo' } } : {})}
      />,
      container,
    );
  });
  await settle();
  return container;
}

describe('inline file chips in the chat timeline', () => {
  test('a verified path span is marked, and a click opens the file', async () => {
    existing = new Set(['src/client/App.tsx']);
    const host = await mount('see `src/client/App.tsx:7` for the shell', { sessionId: 's1' });
    const chip = host.querySelector<HTMLElement>('code[data-file-path]');
    expect(chip?.textContent).toBe('src/client/App.tsx:7');
    expect(chip?.getAttribute('data-file-path')).toBe('src/client/App.tsx');
    expect(chip?.getAttribute('data-file-line')).toBe('7');
    expect(chip?.getAttribute('role')).toBe('button');

    act(() => {
      chip!.dispatchEvent(new win.MouseEvent('click', { bubbles: true }) as unknown as Event);
    });

    expect(opened.map((file) => file.path)).toEqual(['src/client/App.tsx']);
    expect(opened[0].root).toBe('/repo');
  });

  test('a path whose file does not exist stays plain text', async () => {
    existing = new Set(['src/client/App.tsx']);
    const host = await mount('see `src/client/Gone.tsx` and `src/client/App.tsx`', { sessionId: 's1' });
    const chips = host.querySelectorAll<HTMLElement>('code[data-file-path]');
    expect([...chips].map((chip) => chip.getAttribute('data-file-path'))).toEqual(['src/client/App.tsx']);
    expect(host.textContent).toContain('src/client/Gone.tsx');
  });

  test('a bare filename resolves through the workspace index', async () => {
    listed = ['src/client/App.tsx'];
    const host = await mount('`App.tsx` is the shell', { sessionId: 's1' });
    const chip = host.querySelector<HTMLElement>('code[data-file-path]');
    expect(chip?.getAttribute('data-file-path')).toBe('App.tsx');

    act(() => {
      chip!.dispatchEvent(new win.MouseEvent('click', { bubbles: true }) as unknown as Event);
    });
    await settle();

    expect(opened.map((file) => file.path)).toEqual(['src/client/App.tsx']);
  });

  test('a bare filename with no index match stays plain text', async () => {
    const host = await mount('`Missing.tsx` never existed', { sessionId: 's1' });
    expect(host.querySelectorAll('code[data-file-path]')).toHaveLength(0);
  });

  test('Enter on a focused chip opens it', async () => {
    existing = new Set(['src/client/App.tsx']);
    const host = await mount('`src/client/App.tsx`', { sessionId: 's1' });
    const chip = host.querySelector<HTMLElement>('code[data-file-path]')!;

    act(() => {
      chip.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }) as unknown as Event);
    });

    expect(opened.map((file) => file.path)).toEqual(['src/client/App.tsx']);
  });

  test('a click that finishes a text selection does not open a tab', async () => {
    existing = new Set(['src/client/App.tsx']);
    const host = await mount('`src/client/App.tsx`', { sessionId: 's1' });
    const chip = host.querySelector<HTMLElement>('code[data-file-path]')!;
    const range = document.createRange();
    range.selectNodeContents(chip);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    act(() => {
      chip.dispatchEvent(new win.MouseEvent('click', { bubbles: true }) as unknown as Event);
    });

    expect(opened).toEqual([]);
  });

  test('ordinary inline code stays plain text', async () => {
    const host = await mount('`bun test` and `state.user.id`', { sessionId: 's1' });
    expect(host.querySelectorAll('code[data-file-path]')).toHaveLength(0);
  });

  test('a document preview is not the chat: its inline code is not marked', async () => {
    existing = new Set(['src/client/App.tsx']);
    const host = await mount('`src/client/App.tsx`', { sessionId: 's1', document: true });
    expect(host.querySelectorAll('code[data-file-path]')).toHaveLength(0);
  });
});
