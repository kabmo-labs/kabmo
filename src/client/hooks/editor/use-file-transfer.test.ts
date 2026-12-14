/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The editor's Download path: every branch now ends at an HTTP URL the native
 * shell can fetch itself.
 *
 * - text buffer → staged POST, then the returned download URL;
 * - image → validated raw URL with `download=1`;
 * - server-backed byte viewer (PDF/DOCX) → its own raw URL with `download=1`;
 * - handle/device-backed byte viewer → bytes read, staged, then downloaded.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import { useFileTransfer } from '@/client/hooks/editor/use-file-transfer';

const nativeFetch = Bun.fetch;
let clicked: { href: string; download: string; connected: boolean }[] = [];
let requests: { url: string; method: string; body?: unknown }[] = [];
let container: HTMLElement;
let trigger: () => void = () => {};
let transferInput: Parameters<typeof useFileTransfer>[0] | null = null;

function Probe() {
  const { download } = useFileTransfer(transferInput!);
  trigger = download;
  return null;
}

async function flush(): Promise<void> {
  // Advance the async download chain (fetch → json → click) without a wall
  // clock: every step is an already-resolved promise.
  for (let turn = 0; turn < 24; turn += 1) {
    await act(async () => { await Promise.resolve(); });
  }
}

beforeAll(() => {
  const win = new Window({ url: 'http://localhost' });
  installDomGlobals(win);
  win.HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) {
    clicked.push({ href: this.href, download: this.download, connected: this.isConnected });
  };
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  globalThis.fetch = nativeFetch;
  clicked = [];
  requests = [];
  trigger = () => {};
});

afterAll(() => {
  globalThis.fetch = nativeFetch;
  restoreDomGlobals();
});

function installFetch(handler: (url: string, init?: RequestInit) => unknown): void {
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, method: init?.method ?? 'GET', body: init?.body });
    return handler(url, init);
  }) as unknown as typeof fetch;
}

async function mount(options: Parameters<typeof useFileTransfer>[0]): Promise<void> {
  transferInput = options;
  container = document.body.appendChild(document.createElement('div'));
  await act(async () => { render(h(Probe, {}), container); });
}

describe('useFileTransfer download', () => {
  test('a text buffer is staged and downloaded from the returned URL', async () => {
    installFetch((url) => {
      if (url === '/api/download') {
        return { ok: true, status: 200, json: async () => ({ ok: true, url: '/api/download/t1', name: 'notes.md' }) };
      }
      throw new Error(`unexpected ${url}`);
    });

    await mount({
      target: { name: 'notes.md' },
      content: 'edited',
      downloadContent: 'edited\r\n',
      imageUrl: null,
      downloadMimeType: 'text/markdown',
    });
    trigger();
    await flush();

    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual(['POST /api/download']);
    const form = requests[0]!.body as FormData;
    expect(form.get('name')).toBe('notes.md');
    expect(form.get('type')).toBe('text/markdown');
    expect(clicked[0]?.href).toBe('http://localhost/api/download/t1');
    expect(clicked[0]?.download).toBe('notes.md');
  });

  test('a server-backed byte viewer downloads the raw URL after a probe', async () => {
    installFetch((url) => {
      if (url.includes('probe=1')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, name: 'report.pdf' }) };
      }
      throw new Error(`unexpected ${url}`);
    });

    await mount({
      target: { name: 'report.pdf' },
      content: '',
      downloadContent: '',
      imageUrl: null,
      downloadMimeType: 'application/pdf',
      byteViewer: true,
      byteSource: {
        id: 'raw',
        url: '/api/fs/raw?path=report.pdf',
        mimeType: 'application/pdf',
        loadBytes: async () => new ArrayBuffer(0),
      },
    });
    trigger();
    await flush();

    expect(requests.map((r) => r.url)).toEqual(['/api/fs/raw?path=report.pdf&download=1&probe=1']);
    expect(clicked[0]?.href).toBe('http://localhost/api/fs/raw?path=report.pdf&download=1');
    expect(clicked[0]?.download).toBe('report.pdf');
  });

  test('a handle-backed byte viewer reads bytes and stages them', async () => {
    installFetch((url) => {
      if (url === '/api/download') {
        return { ok: true, status: 200, json: async () => ({ ok: true, url: '/api/download/t2', name: 'dropped.docx' }) };
      }
      throw new Error(`unexpected ${url}`);
    });

    await mount({
      target: { name: 'dropped.docx' },
      content: '',
      downloadContent: '',
      imageUrl: null,
      downloadMimeType: 'application/octet-stream',
      byteViewer: true,
      byteSource: {
        id: 'handle-1',
        url: null,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        loadBytes: async () => new Uint8Array([1, 2, 3]).buffer,
      },
    });
    trigger();
    await flush();

    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual(['POST /api/download']);
    const form = requests[0]!.body as FormData;
    expect(form.get('type')).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    expect(clicked[0]?.href).toBe('http://localhost/api/download/t2');
  });
});
