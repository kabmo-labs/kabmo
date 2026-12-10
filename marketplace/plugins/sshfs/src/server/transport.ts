/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The plugin's OWN HTTP surface: raw file bytes, streaming transfers and the
 * terminal's event stream.
 *
 * These are routes rather than RPC methods because the host's RPC route caps a
 * body at 1 MiB: a 4 MiB text read, a 512 KiB upload chunk as base64 (682 KiB),
 * and a terminal's output stream are all things that cap would refuse or
 * corrupt. A plugin HTTP handler receives the real `Request` and returns a real
 * `Response`, so streaming is the platform's own.
 */

import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';
import {
  MAX_READ_BYTES,
  MAX_WRITE_BYTES,
  ROUTES,
  UPLOAD_CHUNK_BYTES,
  parseMountName,
  parseRelativePath,
} from '../protocol';
import { isBinaryBytes, joinRemote, nameOf } from '../paths';
import type { MountManager } from './connection';
import type { ShellRegistry } from './shell';
import { mkdirp, readFileBuffer, readStream, statPath, writeChunk } from './sftp';
import { contentDisposition, encodeChunk, folderSources, releasing, toWebBody } from './transfer';
import { zipStream } from './zip';

export interface TransportDeps {
  manager: MountManager;
  shells: ShellRegistry;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function failure(status: number, error: unknown): Response {
  return json(status, { error: error instanceof Error ? error.message : String(error) });
}

function target(searchParams: URLSearchParams): { mount: string; relative: string } {
  const mount = parseMountName(searchParams.get('mount'));
  if (!mount.ok) throw new Error(mount.error);
  const relative = parseRelativePath(searchParams.get('path') ?? '');
  if (!relative.ok) throw new Error(relative.error);
  return { mount: mount.value, relative: relative.value };
}

function parentOfAbsolute(absolute: string): string {
  const cut = absolute.lastIndexOf('/');
  return cut <= 0 ? '/' : absolute.slice(0, cut);
}

async function serveFile(request: Request, deps: TransportDeps): Promise<Response> {
  const url = new URL(request.url);
  let mount: string;
  let relative: string;
  try {
    ({ mount, relative } = target(url.searchParams));
  } catch (error) {
    return failure(400, error);
  }

  if (request.method === 'GET') {
    try {
      const result = await deps.manager.withSftp(mount, async (session, root) => {
        const absolute = joinRemote(root, relative);
        const file = await readFileBuffer(session, absolute, MAX_READ_BYTES);
        return { file, binary: isBinaryBytes(file.buffer) };
      });
      return new Response(result.file.buffer, {
        headers: {
          'content-type': result.binary ? 'application/octet-stream' : 'text/plain; charset=utf-8',
          'content-length': String(result.file.buffer.byteLength),
          'x-sshfs-binary': result.binary ? '1' : '0',
          'x-sshfs-mtime': String(result.file.mtimeMs ?? ''),
          'cache-control': 'no-store',
        },
      });
    } catch (error) {
      return failure(500, error);
    }
  }

  if (request.method === 'PUT') {
    const declared = Number(request.headers.get('content-length') ?? '0');
    if (Number.isFinite(declared) && declared > MAX_WRITE_BYTES) {
      return failure(413, new Error(`body is over the ${MAX_WRITE_BYTES}-byte write limit`));
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength > MAX_WRITE_BYTES) {
      return failure(413, new Error(`body is over the ${MAX_WRITE_BYTES}-byte write limit`));
    }
    try {
      await deps.manager.withSftp(mount, async (session, root) => {
        const absolute = joinRemote(root, relative);
        await mkdirp(session, parentOfAbsolute(absolute));
        await writeChunk(session, absolute, bytes, 0);
      });
      return json(200, { written: bytes.byteLength });
    } catch (error) {
      return failure(500, error);
    }
  }

  return failure(405, new Error(`${request.method} is not allowed on ${ROUTES.file}`));
}

async function serveDownload(request: Request, deps: TransportDeps): Promise<Response> {
  if (request.method !== 'GET') return failure(405, new Error('GET only'));
  const url = new URL(request.url);
  let mount: string;
  let relative: string;
  try {
    ({ mount, relative } = target(url.searchParams));
  } catch (error) {
    return failure(400, error);
  }

  const lease = await deps.manager.hold(mount);
  try {
    const absolute = joinRemote(lease.root, relative);
    const attrs = await statPath(lease.session, absolute);
    const kind = (attrs.mode ?? 0) & 0o170000;
    if (kind === 0o040000) {
      const name = `${nameOf(relative) || 'root'}.zip`;
      const archive = zipStream(folderSources(lease.session, absolute, nameOf(relative)));
      return new Response(releasing(archive, lease.release), {
        headers: {
          'content-type': 'application/zip',
          'content-disposition': contentDisposition(name),
          'cache-control': 'no-store',
        },
      });
    }
    const stream = releasing(toWebBody(readStream(lease.session, absolute)), lease.release);
    return new Response(stream, {
      headers: {
        'content-type': 'application/octet-stream',
        'content-disposition': contentDisposition(nameOf(relative) || 'download'),
        ...(typeof attrs.size === 'number' ? { 'content-length': String(attrs.size) } : {}),
        'cache-control': 'no-store',
      },
    });
  } catch (error) {
    lease.release();
    return failure(500, error);
  }
}

async function serveUpload(request: Request, deps: TransportDeps): Promise<Response> {
  if (request.method !== 'POST') return failure(405, new Error('POST only'));
  const url = new URL(request.url);
  let mount: string;
  let relative: string;
  try {
    ({ mount, relative } = target(url.searchParams));
  } catch (error) {
    return failure(400, error);
  }
  if (relative === '') return failure(400, new Error('an upload needs a file path'));

  const offset = Number(url.searchParams.get('offset') ?? '0');
  if (!Number.isInteger(offset) || offset < 0) return failure(400, new Error('offset must be a whole number'));

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > UPLOAD_CHUNK_BYTES) {
    return failure(413, new Error(`chunk is over the ${UPLOAD_CHUNK_BYTES}-byte limit`));
  }
  if (bytes.byteLength === 0) return failure(400, new Error('chunk is empty'));

  try {
    await deps.manager.withSftp(mount, async (session, root) => {
      const absolute = joinRemote(root, relative);
      if (offset === 0) await mkdirp(session, parentOfAbsolute(absolute));
      await writeChunk(session, absolute, bytes, offset);
    });
    return json(200, { written: bytes.byteLength, offset });
  } catch (error) {
    return failure(500, error);
  }
}

function serveTerminal(request: Request, deps: TransportDeps): Response {
  if (request.method !== 'GET') return failure(405, new Error('GET only'));
  const sessionId = new URL(request.url).searchParams.get('sessionId') ?? '';
  if (!sessionId) return failure(400, new Error('sessionId is required'));

  const encoder = new TextEncoder();
  let closed = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (payload: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
      };
      const unsubscribe = deps.shells.subscribe(
        sessionId,
        (chunk) => send({ d: encodeChunk(chunk) }),
        () => {
          send({ closed: true });
          closed = true;
          try {
            controller.close();
          } catch {
            // Already closed by the reader.
          }
        },
      );
      const stop = () => {
        unsubscribe();
        closed = true;
        try {
          controller.close();
        } catch {
          // The reader already ended the stream.
        }
      };
      request.signal.addEventListener('abort', stop);
    },
  });

  return new Response(body, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    },
  });
}

/** Mount every route this plugin answers. */
export function registerTransport(api: KabmoPluginApi, deps: TransportDeps): void {
  api.http.route(ROUTES.file, (request) => serveFile(request, deps));
  api.http.route(ROUTES.download, (request) => serveDownload(request, deps));
  api.http.route(ROUTES.upload, (request) => serveUpload(request, deps));
  api.http.route(ROUTES.terminal, (request) => serveTerminal(request, deps));
}
