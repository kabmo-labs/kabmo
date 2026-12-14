/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The browser download helper: every download is now an HTTP URL the host can
 * fetch itself. These cases pin the two shell-facing rules — the URL carries
 * `download=1` without losing its existing query, and page-held bytes are
 * staged before the anchor runs — plus the DOM detail WebKit needs: the anchor
 * is connected when clicked and removed after.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import {
  saveUrl,
  stageDownload,
  withDownloadFlag,
  withQueryParam,
} from '@/client/lib/browser/download';

const nativeFetch = Bun.fetch;
let clicked: { href: string; download: string; connected: boolean }[] = [];

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
  win.HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    clicked.push({ href: this.href, download: this.download, connected: this.isConnected });
  };
});

afterEach(() => {
  globalThis.fetch = nativeFetch;
  clicked = [];
});

afterAll(() => {
  globalThis.fetch = nativeFetch;
  restoreDomGlobals();
});

describe('download URL helpers', () => {
  test('appends a flag to an existing query and keeps a fragment', () => {
    expect(withDownloadFlag('/api/fs/raw?path=a.png&root=%2Fws')).toBe(
      '/api/fs/raw?path=a.png&root=%2Fws&download=1',
    );
    expect(withQueryParam('/api/x#frag', 'download', '1')).toBe('/api/x?download=1#frag');
  });

  test('adds a question mark when the URL had no query', () => {
    expect(withDownloadFlag('/api/x')).toBe('/api/x?download=1');
  });
});

describe('saveUrl', () => {
  test('clicks a connected hidden anchor and removes it again', () => {
    saveUrl('/api/download/token', 'notes.md');

    expect(clicked).toEqual([
      { href: 'http://localhost/api/download/token', download: 'notes.md', connected: true },
    ]);
    expect(document.querySelectorAll('a')).toHaveLength(0);
  });
});

describe('stageDownload', () => {
  test('posts the bytes, validates the response, then downloads its URL', async () => {
    const calls: { url: string; method: string; body: FormData }[] = [];
    globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
      calls.push({ url: String(input), method: init?.method ?? 'GET', body: init?.body as FormData });
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, url: '/api/download/token', name: 'notes.md' }),
      };
    }) as unknown as typeof fetch;

    await stageDownload(new Blob(['# hi'], { type: 'text/markdown' }), 'notes.md');

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('/api/download');
    expect(calls[0]!.method).toBe('POST');
    expect(calls[0]!.body.get('name')).toBe('notes.md');
    expect(calls[0]!.body.get('type')).toBe('text/markdown');
    expect(clicked.map((entry) => entry.href)).toEqual(['http://localhost/api/download/token']);
  });

  test('a refused stage throws and downloads nothing', async () => {
    globalThis.fetch = (async () => ({
      ok: false,
      status: 413,
      json: async () => ({ error: 'That file is too large to download.' }),
    })) as unknown as typeof fetch;

    await expect(stageDownload(new Blob(['x']), 'huge.bin')).rejects.toThrow('too large');
    expect(clicked).toEqual([]);
  });
});
