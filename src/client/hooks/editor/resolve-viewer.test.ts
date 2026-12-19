/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `resolveViewer` — the viewer a tab gets, and where its bytes come from.
 *
 * Every rule here fails SILENTLY when wrong, which is why they are pinned:
 *
 * 1. the viewer comes from the PATH alone, so the pane, the toolbar and the
 *    phone's editor cannot disagree about which file has a rendered form;
 * 2. a handle-backed tab has no server path — its `path` is only a display name
 *    — so a raw URL built from it would fetch an unrelated file;
 * 3. an image keeps its own `imageUrl` field (the image viewer and the transfer
 *    path read it) while every other byte viewer takes the source object.
 *
 * The cache-bust is the fourth: an image's URL carries `&v=<revision>.<activation>`
 * because a browser keys a decoded picture on the URL alone and will reuse the
 * old frame for an identical one even under `no-store`; the other byte viewers
 * key their re-read on `revision` directly rather than on the URL.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { resolveViewer as ResolveViewer } from '@/client/hooks/editor/resolve-viewer';
import type { openHandleAsTab as OpenHandleAsTab } from '@/client/lib/launch/file-handlers';

let resolveViewer: typeof ResolveViewer;
let openHandleAsTab: typeof OpenHandleAsTab;

beforeAll(async () => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
  ({ resolveViewer } = await import('@/client/hooks/editor/resolve-viewer'));
  ({ openHandleAsTab } = await import('@/client/lib/launch/file-handlers'));
});

afterAll(() => {
  restoreDomGlobals();
});

/** A handle over some bytes, as a drop or a launch produces. */
function fakeHandle(name: string, bytes: Uint8Array): FileSystemFileHandle {
  return {
    kind: 'file',
    name,
    getFile: async () => ({
      name,
      size: bytes.byteLength,
      slice: (start: number, end?: number) => ({ arrayBuffer: async () => bytes.slice(start, end).buffer }),
      arrayBuffer: async () => bytes.buffer,
      text: async () => new TextDecoder().decode(bytes),
    }),
  } as unknown as FileSystemFileHandle;
}

describe('resolveViewer', () => {
  test('the viewer comes from the path', () => {
    expect(resolveViewer({ path: 'notes.md' }, 0, 1).viewerKind).toBe('markdown');
    expect(resolveViewer({ path: 'report.pdf' }, 0, 1).viewerKind).toBe('pdf');
    expect(resolveViewer({ path: 'sheet.xlsx' }, 0, 1).viewerKind).toBe('spreadsheet');
    expect(resolveViewer({ path: 'data.csv' }, 0, 1).viewerKind).toBe('csv');
    expect(resolveViewer({ path: 'logo.svg' }, 0, 1).viewerKind).toBe('svg');
    expect(resolveViewer({ path: 'src/app.ts' }, 0, 1).viewerKind).toBe('code');
    expect(resolveViewer(null, 0, 1).viewerKind).toBe('code');
  });

  test('a byte viewer is marked binary; a text viewer is not', () => {
    for (const path of ['report.pdf', 'brief.docx', 'book.xlsx', 'pic.png']) {
      expect(resolveViewer({ path }, 0, 1).isBinaryViewer).toBe(true);
    }
    // CSV and SVG read the TEXT buffer, so neither is a byte viewer.
    for (const path of ['data.csv', 'logo.svg', 'notes.md', 'src/app.ts']) {
      expect(resolveViewer({ path }, 0, 1).isBinaryViewer).toBe(false);
    }
  });

  test('a workspace image gets its raw URL, cache-busted per activation', () => {
    const resolved = resolveViewer({ path: 'pic.png', root: '/ws', repo: 'projects/token' }, 7, 42);
    expect(resolved.isImage).toBe(true);
    expect(resolved.imageUrl).toBe(resolved.byteSource.url);
    expect(resolved.imageUrl).toContain('/api/fs/raw');
    expect(resolved.imageUrl).toContain('path=pic.png');
    expect(resolved.imageUrl).toContain('root=%2Fws');
    expect(resolved.imageUrl).toContain('repo=projects%2Ftoken');
    // The revision is the manual Reload lever, the generation the activation.
    expect(resolved.imageUrl).toContain('&v=7.42');
    expect(resolveViewer({ path: 'pic.png', root: '/ws' }, 8, 42).imageUrl).toContain('&v=8.42');
    // A tab switch back is a new activation, so it must not name the frame the
    // browser already decoded from the previous visit.
    expect(resolveViewer({ path: 'pic.png', root: '/ws' }, 8, 43).imageUrl).not.toBe(
      resolveViewer({ path: 'pic.png', root: '/ws' }, 8, 42).imageUrl,
    );
  });

  test('a handle-backed tab never gets a raw URL, even though it carries a path', async () => {
    // A real registration, because that is what puts the handle in the registry
    // `byteSourceFor` reads — a made-up id would prove nothing about the source.
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    // The id is read from the event the open actually dispatches, never
    // hardcoded: the handle counter is module state shared with every other
    // suite in the run, so `drop-0` belongs to whichever file registered first.
    let handleId: string | undefined;
    const capture = (event: Event) => {
      handleId = (event as CustomEvent<{ handleId?: string }>).detail?.handleId;
    };
    window.addEventListener('omp:open-file', capture);
    try {
      const opened = await openHandleAsTab(fakeHandle('dropped.png', bytes), 'drop');
      expect(opened.ok).toBe(true);
    } finally {
      window.removeEventListener('omp:open-file', capture);
    }
    if (!handleId) throw new Error('the open did not carry a handle id');

    const resolved = resolveViewer({ path: 'dropped.png', handleId }, 0, 1);
    // No server path → no raw URL, and the picture is drawn from the handle.
    expect(resolved.byteSource.url).toBeNull();
    expect(resolved.imageUrl).toBeNull();
    // `isImage` is the workspace-path branch; a handle-backed picture takes the
    // generic byte-viewer branch and reads its bytes through the handle.
    expect(resolved.isImage).toBe(false);
    expect(resolved.viewerKind).toBe('image');
    expect(resolved.byteSource.id).toBe(handleId);
    expect(resolved.byteSource.loadBytes).not.toBeNull();
    // And the bytes really come back through it.
    const read = new Uint8Array(await resolved.byteSource.loadBytes!());
    expect(read.slice(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
  });

  test('an inline attachment (content, no path) has no byte source', () => {
    const resolved = resolveViewer({ path: 'pic.png', content: 'not-a-path' }, 0, 1);
    expect(resolved.isImage).toBe(false);
    expect(resolved.imageUrl).toBeNull();
    expect(resolved.byteSource.url).toBeNull();
  });

  test('a video is a streamed byte viewer with no cache-bust on its raw URL', () => {
    const resolved = resolveViewer({ path: 'clip.mp4', root: '/ws' }, 3, 1);
    expect(resolved.viewerKind).toBe('video');
    expect(resolved.isBinaryViewer).toBe(true);
    expect(resolved.isImage).toBe(false);
    expect(resolved.imageUrl).toBeNull();
    expect(resolved.byteSource.url).toContain('/api/fs/raw');
    expect(resolved.byteSource.url).toContain('path=clip.mp4');
    expect(resolved.byteSource.url).not.toContain('&v=');
    // The byte source is the generic one; the video viewer prefers `url` and
    // only falls back to `loadBytes` for a handle-backed tab.
    expect(resolved.byteSource.loadBytes).not.toBeNull();
  });

  test('an audio viewer streams the raw URL with no image cache-bust', () => {
    const resolved = resolveViewer({ path: 'track.mp3', root: '/ws' }, 3, 1);
    expect(resolved.viewerKind).toBe('audio');
    expect(resolved.isBinaryViewer).toBe(true);
    expect(resolved.isImage).toBe(false);
    expect(resolved.imageUrl).toBeNull();
    expect(resolved.byteSource.url).toContain('/api/fs/raw');
    expect(resolved.byteSource.url).toContain('path=track.mp3');
    expect(resolved.byteSource.url).not.toContain('&v=');
  });

  test('a document viewer takes the source object, not an imageUrl', () => {
    const resolved = resolveViewer({ path: 'report.pdf', root: '/ws' }, 3, 1);
    expect(resolved.isImage).toBe(false);
    expect(resolved.imageUrl).toBeNull();
    expect(resolved.byteSource.url).toContain('/api/fs/raw');
    expect(resolved.byteSource.url).toContain('path=report.pdf');
    // No cache-bust on a non-image byte viewer: it re-reads on `revision`.
    expect(resolved.byteSource.url).not.toContain('&v=');
  });

  test('an unsupported server-backed file still exposes its raw URL for download', () => {
    const resolved = resolveViewer({ path: 'app.apk', root: '/ws', repo: 'tools' }, 3, 1);
    expect(resolved.viewerKind).toBe('code');
    expect(resolved.isBinaryViewer).toBe(false);
    expect(resolved.rawUrl).toContain('/api/fs/raw');
    expect(resolved.rawUrl).toContain('path=app.apk');
    expect(resolved.rawUrl).toContain('root=%2Fws');
    expect(resolved.rawUrl).toContain('repo=tools');
    // A handle-backed file has no server path, so there is nothing to fetch.
    expect(resolveViewer({ path: 'app.apk', handleId: 'handle-1' }, 3, 1).rawUrl).toBeNull();
  });
});
