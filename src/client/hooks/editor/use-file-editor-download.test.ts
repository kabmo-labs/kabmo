/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The editor's Download control for a file the editor cannot open.
 *
 * A refused read leaves no buffer, so the old transfer path staged an empty
 * buffer and saved a zero-byte file. The download must instead resolve the
 * file's raw URL and hand that HTTP URL to the shell.
 */

import { describe, expect, test } from 'bun:test';
import { createEditorHarness, freshState, stubFetch } from '@/test-support/file-editor.test-util';

const editor = createEditorHarness();

describe('useFileEditor download', () => {
  test('an unsupported file downloads its raw bytes instead of a zero-byte buffer', async () => {
    const state = freshState();
    state.readRefusal = { status: 415, error: 'This file is not text.', kind: 'binary' };
    stubFetch(state);
    await editor.mount({ id: 'apk', name: 'app.apk', path: 'app.apk', root: '/ws' });

    const requests: string[] = [];
    const baseFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      requests.push(url);
      if (url.includes('/api/fs/raw') && url.includes('probe=1')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, name: 'app.apk' }) };
      }
      return baseFetch(input, init);
    }) as typeof fetch;

    const clicked: string[] = [];
    const proto = Object.getPrototypeOf(document.createElement('a')) as HTMLAnchorElement;
    const originalClick = proto.click;
    proto.click = function click(this: HTMLAnchorElement) {
      clicked.push(`${this.getAttribute('href')}|${this.download}`);
    };
    try {
      editor.mounted?.download();
      await editor.settle();
    } finally {
      proto.click = originalClick;
      globalThis.fetch = baseFetch;
    }

    expect(requests).toEqual(['/api/fs/raw?path=app.apk&root=%2Fws&download=1&probe=1']);
    expect(clicked).toEqual(['/api/fs/raw?path=app.apk&root=%2Fws&download=1|app.apk']);
  });

  test('a loaded text file downloads its buffer with the file line endings', async () => {
    const state = freshState('const a = 1;\r\nconst b = 2;\r\n');
    stubFetch(state);
    await editor.mount({ id: 'notes', name: 'notes.md', path: 'notes.md', root: '/ws' });

    const posted: FormData[] = [];
    const urls: string[] = [];
    const baseFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      urls.push(url);
      if (url === '/api/download' && init?.method === 'POST') {
        posted.push(init.body as FormData);
        return { ok: true, status: 200, json: async () => ({ ok: true, url: '/api/download/t9', name: 'notes.md' }) };
      }
      return baseFetch(input, init);
    }) as typeof fetch;

    const clicked: string[] = [];
    const proto = Object.getPrototypeOf(document.createElement('a')) as HTMLAnchorElement;
    const originalClick = proto.click;
    proto.click = function click(this: HTMLAnchorElement) {
      clicked.push(`${this.getAttribute('href')}|${this.download}`);
    };
    try {
      editor.mounted?.download();
      await editor.settle();
    } finally {
      proto.click = originalClick;
      globalThis.fetch = baseFetch;
    }

    expect(urls).toEqual(['/api/download']);
    expect(posted).toHaveLength(1);
    expect(posted[0]?.get('name')).toBe('notes.md');
    expect(await (posted[0]?.get('file') as Blob).text()).toBe('const a = 1;\r\nconst b = 2;\r\n');
    expect(clicked).toEqual(['/api/download/t9|notes.md']);
  });
});
