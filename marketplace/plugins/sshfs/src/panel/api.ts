/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The browser's half of the plugin's HTTP surface, and the SSE reader.
 *
 * Every URL is built from the plugin id the HOST gave this component, never a
 * literal: a plugin that hardcoded its id would call nothing the day the
 * manifest's id changed, and the host is the one party that cannot be wrong
 * about which plugin is running.
 */

import { ROUTES } from '../protocol';

export interface FilePayload {
  bytes: Uint8Array;
  binary: boolean;
  mtimeMs: number | null;
}

function base(pluginId: string): string {
  return `/api/plugins/${encodeURIComponent(pluginId)}/http`;
}

export function routeUrl(
  pluginId: string,
  route: string,
  params: Record<string, string | number | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const query = search.toString();
  return `${base(pluginId)}${route}${query ? `?${query}` : ''}`;
}

export function downloadUrl(pluginId: string, mount: string, path: string): string {
  return routeUrl(pluginId, ROUTES.download, { mount, path });
}

export async function fetchFile(pluginId: string, mount: string, path: string): Promise<FilePayload> {
  const response = await fetch(routeUrl(pluginId, ROUTES.file, { mount, path }), { cache: 'no-store' });
  if (!response.ok) throw new Error(await errorOf(response));
  const bytes = new Uint8Array(await response.arrayBuffer());
  const mtime = Number(response.headers.get('x-sshfs-mtime') ?? '');
  return {
    bytes,
    binary: response.headers.get('x-sshfs-binary') === '1',
    mtimeMs: Number.isFinite(mtime) && mtime > 0 ? mtime : null,
  };
}

export async function writeFile(pluginId: string, mount: string, path: string, content: string): Promise<void> {
  const response = await fetch(routeUrl(pluginId, ROUTES.file, { mount, path }), {
    method: 'PUT',
    body: content,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
  if (!response.ok) throw new Error(await errorOf(response));
}

export async function uploadChunk(
  pluginId: string,
  mount: string,
  path: string,
  offset: number,
  bytes: Uint8Array,
): Promise<void> {
  const response = await fetch(routeUrl(pluginId, ROUTES.upload, { mount, path, offset }), {
    method: 'POST',
    body: bytes,
    headers: { 'content-type': 'application/octet-stream' },
  });
  if (!response.ok) throw new Error(await errorOf(response));
}

async function errorOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === 'string') return body.error;
  } catch {
    // A non-JSON failure still needs a message.
  }
  return `request failed with status ${response.status}`;
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) out[index] = binary.charCodeAt(index);
  return out;
}

export interface TerminalStreamHandlers {
  onChunk: (bytes: Uint8Array) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

/**
 * Read the terminal's event stream until the session or the reader ends.
 *
 * SSE rather than the plugin's realtime topic because output is ordered: a
 * topic hands out one snapshot per publish, and terminal bytes between two
 * publishes would simply be gone.
 */
export async function readTerminalStream(
  url: string,
  signal: AbortSignal,
  handlers: TerminalStreamHandlers,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(url, { signal, cache: 'no-store' });
  } catch (error) {
    if (signal.aborted) return;
    handlers.onError(error instanceof Error ? error.message : String(error));
    return;
  }
  if (!response.ok || !response.body) {
    handlers.onError(`terminal stream failed with status ${response.status}`);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    handlers.onClose();
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut = buffer.indexOf('\n\n');
      while (cut !== -1) {
        const frame = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        for (const line of frame.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          const payload = JSON.parse(line.slice(6)) as { d?: string; closed?: boolean };
          if (typeof payload.d === 'string') handlers.onChunk(decodeBase64(payload.d));
          if (payload.closed === true) finish();
        }
        cut = buffer.indexOf('\n\n');
      }
    }
  } catch (error) {
    if (!signal.aborted) handlers.onError(error instanceof Error ? error.message : String(error));
  } finally {
    finish();
  }
}
