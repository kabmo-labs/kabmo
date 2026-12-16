/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The read route's gate: which files it will hand back as TEXT.
 *
 * This is the one place a binary or oversized file can be stopped before it
 * reaches an editor buffer. It matters because the failure is not cosmetic —
 * the editor's buffer is empty after a refused read, and Save is only disabled
 * by `loadError`, so a route that answered mojibake left a buffer the next save
 * wrote straight back over the real file.
 *
 * The tests drive the real handler against real files on disk, because the
 * classification reads the file's leading bytes and its stat size.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'fs';
import path from 'path';
import { listDirectory, readFile } from '@/server/routes/fs/read';
import { canTestPermissions } from '@/test-support/platform';
import { EDITOR_MAX_FILE_BYTES, PDF_MAX_FILE_BYTES } from '@kabmo-labs/kabmo-fs/media/file-kind';
import { formatBytes } from '@kabmo-labs/kabmo-format/number';

const DIR = path.join(process.cwd(), 'tmp-read-gate');

afterEach(() => {
  fs.rmSync(DIR, { recursive: true, force: true });
});

async function read(relPath: string) {
  const url = new URL('http://localhost/api/fs/read');
  url.searchParams.set('path', relPath);
  url.searchParams.set('root', DIR);
  const res = await readFile({ request: new Request(url) } as never);
  return { status: res.status, body: (await res.json()) as { content?: string; error?: string; kind?: string } };
}

function write(relPath: string, bytes: Uint8Array | string) {
  const target = path.join(DIR, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
  return target;
}

async function list(relPath: string) {
  const url = new URL('http://localhost/api/fs/dir');
  url.searchParams.set('root', DIR);
  url.searchParams.set('path', relPath);
  const res = await listDirectory({ request: new Request(url) } as never);
  return { status: res.status, body: (await res.json()) as { error?: string; code?: string } };
}

describe('fs directory listing', () => {
  test.skipIf(!canTestPermissions)('reports an unreadable directory as permission denied', async () => {
    const locked = path.join(DIR, 'locked');
    fs.mkdirSync(locked, { recursive: true });
    fs.chmodSync(locked, 0o000);
    try {
      const { status, body } = await list('locked');

      expect(status).toBe(403);
      expect(body.code).toBe('permission_denied');
      expect(body.error).toBe(`Permission denied: ${locked}`);
    } finally {
      fs.chmodSync(locked, 0o755);
    }
  });
});

describe('fs read gate', () => {
  test('a text file is returned as its content', async () => {
    write('notes.md', '# hello\n');
    const { status, body } = await read('notes.md');

    expect(status).toBe(200);
    expect(body.content).toBe('# hello\n');
  });

  test('an extensionless file with text bytes is still text', async () => {
    write('bin/run', '#!/bin/sh\necho hi\n');
    const { status, body } = await read('bin/run');

    expect(status).toBe(200);
    expect(body.content).toContain('echo hi');
  });

  test('a file with a NUL byte is refused as binary, with a reason', async () => {
    // A zip's own magic: PK\x03\x04. The NUL is what the sniff sees.
    write('archive.zip', new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x00, 0x00, 0x00, 0x00]));
    const { status, body } = await read('archive.zip');

    expect(status).toBe(415);
    expect(body.kind).toBe('binary');
    expect(body.error).toContain('not text');
  });

  test('a NUL deep past the sniff window is NOT detected, and that is the trade', async () => {
    // 8 KiB of text, then a NUL. The head is what is inspected, so this reads
    // as text — a deliberate bound, pinned so a future change to the window is
    // a visible decision rather than an accident.
    const head = new Uint8Array(9000).fill(0x61);
    head[8500] = 0x00;
    write('late-nul.dat', head);
    const { status } = await read('late-nul.dat');

    expect(status).toBe(200);
  });

  test('a file over the ceiling is refused for size, naming both numbers', async () => {
    write('huge.log', new Uint8Array(EDITOR_MAX_FILE_BYTES + 1).fill(0x61));
    const { status, body } = await read('huge.log');

    expect(status).toBe(415);
    expect(body.kind).toBe('too-large');
    // Derived from the constant, not spelled out: the sentence and the gate must
    // name the same number, and a literal here would pass while they drifted.
    expect(body.error).toContain(formatBytes(EDITOR_MAX_FILE_BYTES));
  });

  // A PDF is streamed to Chrome's own viewer through `/api/fs/raw`, so the text
  // ceiling has no bearing on it — the route must point at the raw route rather
  // than refuse it. Refusing it was the bug: the size test ran before the
  // document branch, so a 6 MB PDF was answered "larger than the 5.00 MB the
  // editor opens". 6 MB is the size that was over the old text ceiling and is
  // still a perfectly ordinary PDF.
  //
  // It is written at 6 MB rather than at `EDITOR_MAX_FILE_BYTES + 1` because the
  // two ceilings are independent: the text one is now ABOVE the PDF one, so
  // "past text, under PDF" is no longer a size that exists.
  test('a PDF past the old text ceiling is still served by the raw route', async () => {
    write('report.pdf', new Uint8Array(6 * 1024 * 1024).fill(0x25));
    const { status, body } = await read('report.pdf');

    expect(status).toBe(400);
    expect(body.error).toContain('/api/fs/raw');
    expect(body.kind).toBeUndefined();
  });

  test('a PDF past its own ceiling is refused before the document branch', async () => {
    write('enormous.pdf', new Uint8Array(PDF_MAX_FILE_BYTES + 1).fill(0x25));
    const { status, body } = await read('enormous.pdf');

    expect(status).toBe(415);
    expect(body.kind).toBe('too-large');
    expect(body.error).toContain(formatBytes(PDF_MAX_FILE_BYTES));
  });

  test('a PDF past the PDF ceiling is refused for size, naming 30 MB', async () => {
    write('huge.pdf', new Uint8Array(PDF_MAX_FILE_BYTES + 1).fill(0x25));
    const { status, body } = await read('huge.pdf');

    expect(status).toBe(415);
    expect(body.kind).toBe('too-large');
    expect(body.error).toContain('30.00 MB');
  });

  test('an image is refused with the raw-route pointer, not the kind refusal', async () => {
    // The PNG signature is also a raster image by extension, so the image
    // branch wins before the binary sniff — the editor paints it, not refuses.
    write('shot.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]));
    const { status, body } = await read('shot.png');

    expect(status).toBe(400);
    expect(body.error).toContain('/api/fs/raw');
  });

  test('an mp4 is pointed at the raw route instead of refused as binary', async () => {
    // An MP4 header carries NULs, so the binary sniff would refuse it before
    // the video branch is reached — the same failure the image and document
    // branches exist to prevent.
    write('clip.mp4', new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]));
    const { status, body } = await read('clip.mp4');

    expect(status).toBe(400);
    expect(body.error).toContain('/api/fs/raw');
    expect(body.kind).toBeUndefined();
  });

  test('an audio file is pointed at the raw route instead of refused as binary', async () => {
    write('track.mp3', new Uint8Array([0x49, 0x44, 0x33, 0x00]));
    const { status, body } = await read('track.mp3');

    expect(status).toBe(400);
    expect(body.error).toContain('/api/fs/raw');
    expect(body.kind).toBeUndefined();
  });

  test('a directory is not a file, and is reported as not found', async () => {
    fs.mkdirSync(path.join(DIR, 'folder'), { recursive: true });
    const { status } = await read('folder');

    // `Bun.file().exists()` is false for a directory, so the not-found branch
    // answers first and the `isDirectory` check below it is unreachable for a
    // real folder. Pinned as the route's actual behavior rather than the
    // intended one, so a change here is visible.
    expect(status).toBe(404);
  });

  test('a path outside the root is refused', async () => {
    const url = new URL('http://localhost/api/fs/read');
    url.searchParams.set('path', '../../etc/passwd');
    url.searchParams.set('root', DIR);
    const res = await readFile({ request: new Request(url) } as never);

    expect(res.status).toBe(403);
  });
});
