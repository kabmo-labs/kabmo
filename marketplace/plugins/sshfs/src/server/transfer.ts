/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Streaming plumbing shared by the download and upload routes.
 *
 * Three shapes the platform does not hand over directly:
 *
 * - An ssh2 read stream is a Node stream; the route answers a WHATWG `BodyInit`,
 *   so the one conversion lives here.
 * - A folder download needs an inventory that yields files as ZIP entries
 *   WITHOUT reading them until the archive reaches them, which is why the walk
 *   is a generator and each entry's chunks are a second generator.
 * - A `Content-Disposition` filename has to survive a name with quotes and
 *   non-ASCII characters; the ASCII fallback plus `filename*` is the pair every
 *   browser understands.
 */

import { Readable } from 'node:stream';
import type { SftpReadStream, SftpSession } from './sftp';
import { readStream } from './sftp';
import { listDir } from './sftp';
import type { ZipSource } from './zip';

/** Chunks of one remote file, as an `AsyncIterable` the ZIP writer can pull. */
export async function* chunksOf(stream: SftpReadStream): AsyncIterable<Uint8Array> {
  const queue: Uint8Array[] = [];
  let finished = false;
  let failure: Error | null = null;
  let wake: (() => void) | null = null;
  const notify = () => {
    const resolve = wake;
    wake = null;
    resolve?.();
  };
  stream.on('data', (chunk) => {
    queue.push(chunk);
    notify();
  });
  stream.on('end', () => {
    finished = true;
    notify();
  });
  stream.on('close', () => {
    finished = true;
    notify();
  });
  stream.on('error', (error) => {
    failure = error;
    finished = true;
    notify();
  });
  while (true) {
    if (failure !== null) throw failure;
    const chunk = queue.shift();
    if (chunk !== undefined) {
      yield chunk;
      continue;
    }
    if (finished) return;
    const { promise, resolve } = Promise.withResolvers<void>();
    wake = resolve;
    await promise;
  }
}

/**
 * Every file under `absolute`, as ZIP entries named after their path under
 * `prefix`. Symlinks and special files are skipped: a link can point outside
 * the mount, and a socket cannot be archived.
 */
export async function* folderSources(
  session: SftpSession,
  absolute: string,
  prefix: string,
): AsyncGenerator<ZipSource> {
  const entries = await listDir(session, absolute);
  for (const entry of entries) {
    if (entry.kind === 'link' || entry.kind === 'other') continue;
    const child = `${absolute.replace(/\/+$/, '')}/${entry.name}`;
    const name = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.kind === 'dir') {
      yield* folderSources(session, child, name);
    } else {
      yield { name, chunks: chunksOf(readStream(session, child)) };
    }
  }
}

/** A Node read stream as the route's body. */
export function toWebBody(stream: SftpReadStream): ReadableStream<Uint8Array> {
  return Readable.toWeb(stream as unknown as Readable) as unknown as ReadableStream<Uint8Array>;
}

export function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** The bytes of a folder or file, base64 for an SSE frame. */
export function encodeChunk(chunk: Uint8Array): string {
  return Buffer.from(chunk).toString('base64');
}

/** Run `release` when a stream ends, errors or is cancelled — and only then. */
export function releasing(stream: ReadableStream<Uint8Array>, release: () => void): ReadableStream<Uint8Array> {
  const reader = stream.getReader();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    release();
  };
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const next = await reader.read();
      if (next.done) {
        finish();
        controller.close();
        return;
      }
      controller.enqueue(next.value);
    },
    async cancel(reason) {
      finish();
      await reader.cancel(reason);
    },
  });
}
