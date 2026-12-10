/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * SFTP operations over a minimal structural interface.
 *
 * The types are declared here rather than imported from `ssh2` so this module
 * is testable with a plain object — the ssh2 handle is cast once, at the
 * connection boundary, and every rule below (caps, traversal, recursive delete,
 * error text) is exercised without a server.
 */

import type { FsEntry, FsKind } from '../protocol';

export interface SftpAttrs {
  mode?: number;
  size?: number;
  mtime?: number;
}

export interface SftpEntry {
  filename: string;
  attrs: SftpAttrs;
}

export interface SftpReadStream {
  on(event: 'data', listener: (chunk: Uint8Array) => void): void;
  on(event: 'end' | 'close', listener: () => void): void;
  on(event: 'error', listener: (error: Error) => void): void;
  destroy(): void;
}

export interface SftpWriteStream {
  on(event: 'close' | 'finish', listener: () => void): void;
  on(event: 'error', listener: (error: Error) => void): void;
  write(chunk: Uint8Array): boolean;
  end(): void;
}

export interface SftpSession {
  readdir(path: string, callback: (error: Error | null | undefined, list: SftpEntry[]) => void): void;
  stat(path: string, callback: (error: Error | null | undefined, attrs: SftpAttrs) => void): void;
  lstat(path: string, callback: (error: Error | null | undefined, attrs: SftpAttrs) => void): void;
  mkdir(path: string, callback: (error?: Error | null) => void): void;
  unlink(path: string, callback: (error?: Error | null) => void): void;
  rmdir(path: string, callback: (error?: Error | null) => void): void;
  rename(from: string, to: string, callback: (error?: Error | null) => void): void;
  createReadStream(path: string): SftpReadStream;
  createWriteStream(path: string, options?: { flags?: string; mode?: number; start?: number }): SftpWriteStream;
}

const S_IFMT = 0o170000;
const S_IFDIR = 0o040000;
const S_IFLNK = 0o120000;
const NO_SUCH_FILE = 2;
const PERMISSION_DENIED = 3;

export class SftpError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SftpError';
  }
}

function friendly(name: string, error: unknown): SftpError {
  const code = (error as { code?: number | string } | null)?.code;
  if (code === NO_SUCH_FILE) return new SftpError(`${name}: not found`, { cause: error });
  if (code === PERMISSION_DENIED) return new SftpError(`${name}: permission denied`, { cause: error });
  const message = error instanceof Error ? error.message : String(error);
  return new SftpError(`${name}: ${message}`, { cause: error });
}

function call<Result>(invoke: (callback: (error: Error | null | undefined, result: Result) => void) => void): Promise<Result> {
  const { promise, resolve, reject } = Promise.withResolvers<Result>();
  invoke((error, result) => {
    if (error) reject(error);
    else resolve(result);
  });
  return promise;
}

export function kindFromMode(mode: number | undefined): FsKind {
  if (mode === undefined) return 'file';
  const type = mode & S_IFMT;
  if (type === S_IFDIR) return 'dir';
  if (type === S_IFLNK) return 'link';
  if (type === 0o100000) return 'file';
  return 'other';
}

export async function listDir(session: SftpSession, absolute: string): Promise<FsEntry[]> {
  let raw: SftpEntry[];
  try {
    raw = await call<SftpEntry[]>((cb) => session.readdir(absolute, cb));
  } catch (error) {
    throw friendly(absolute, error);
  }
  return raw
    .filter((entry) => entry.filename !== '.' && entry.filename !== '..')
    .map((entry) => ({
      name: entry.filename,
      kind: kindFromMode(entry.attrs.mode),
      size: entry.attrs.size ?? 0,
      mtimeMs: entry.attrs.mtime === undefined ? null : entry.attrs.mtime * 1000,
      mode: entry.attrs.mode ?? null,
    }));
}

export async function statPath(session: SftpSession, absolute: string): Promise<SftpAttrs> {
  try {
    return await call<SftpAttrs>((cb) => session.stat(absolute, cb));
  } catch (error) {
    throw friendly(absolute, error);
  }
}

/** Read a file into memory, refusing BEFORE the read when it exceeds `max`. */
export async function readFileBuffer(
  session: SftpSession,
  absolute: string,
  max: number,
): Promise<{ buffer: Uint8Array; mtimeMs: number | null; mode: number | null }> {
  const attrs = await statPath(session, absolute);
  if (typeof attrs.size === 'number' && attrs.size > max) {
    throw new SftpError(`${absolute}: file is ${attrs.size} bytes, over the ${max}-byte limit`);
  }
  const stream = session.createReadStream(absolute);
  const { promise, resolve, reject } = Promise.withResolvers<Uint8Array[]>();
  const chunks: Uint8Array[] = [];
  let total = 0;
  stream.on('data', (chunk) => {
    total += chunk.byteLength;
    if (total > max) {
      stream.destroy();
      reject(new SftpError(`${absolute}: file grew past the ${max}-byte limit while reading`));
      return;
    }
    chunks.push(chunk);
  });
  stream.on('error', (error) => reject(friendly(absolute, error)));
  stream.on('end', () => resolve(chunks));
  stream.on('close', () => resolve(chunks));
  const parts = await promise;
  const buffer = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    buffer.set(part, offset);
    offset += part.byteLength;
  }
  return {
    buffer,
    mtimeMs: attrs.mtime === undefined ? null : attrs.mtime * 1000,
    mode: attrs.mode ?? null,
  };
}

/** Replace a file's contents in one write. */
export async function writeFileBuffer(session: SftpSession, absolute: string, bytes: Uint8Array): Promise<void> {
  const stream = session.createWriteStream(absolute, { flags: 'w', mode: 0o644 });
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  stream.on('close', resolve);
  stream.on('finish', resolve);
  stream.on('error', (error) => reject(friendly(absolute, error)));
  // `write` before `end`: an `end`-only stream truncates the file.
  stream.write(bytes);
  stream.end();
  await promise;
}

/** The stream handle for a download; the caller owns backpressure. */
export function readStream(session: SftpSession, absolute: string): SftpReadStream {
  return session.createReadStream(absolute);
}

/**
 * Write one chunk at `offset`. Offset 0 truncates (the first chunk of an
 * upload); every later chunk requires the file to exist and appends in place.
 */
export async function writeChunk(
  session: SftpSession,
  absolute: string,
  bytes: Uint8Array,
  offset: number,
): Promise<void> {
  const stream = session.createWriteStream(absolute, {
    flags: offset === 0 ? 'w' : 'r+',
    mode: 0o644,
    start: offset,
  });
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  stream.on('close', resolve);
  stream.on('finish', resolve);
  stream.on('error', (error) => reject(friendly(absolute, error)));
  stream.write(bytes);
  stream.end();
  await promise;
}

/** Create a directory and every missing parent. */
export async function mkdirp(session: SftpSession, absolute: string): Promise<void> {
  if (absolute === '' || absolute === '/') return;
  const parts = absolute.split('/').filter((part) => part !== '');
  let current = '';
  for (const part of parts) {
    current = `${current}/${part}`;
    try {
      await call<SftpAttrs>((cb) => session.stat(current, cb));
    } catch (error) {
      const code = (error as { code?: number } | null)?.code;
      if (code !== NO_SUCH_FILE) throw friendly(current, error);
      try {
        await call<void>((cb) => session.mkdir(current, cb));
      } catch (mkdirError) {
        throw friendly(current, mkdirError);
      }
    }
  }
}

/** Recursive delete; a symlink is unlinked, never followed. */
export async function removePath(session: SftpSession, absolute: string): Promise<void> {
  let attrs: SftpAttrs;
  try {
    attrs = await call<SftpAttrs>((cb) => session.lstat(absolute, cb));
  } catch (error) {
    throw friendly(absolute, error);
  }
  if (kindFromMode(attrs.mode) !== 'dir') {
    try {
      await call<void>((cb) => session.unlink(absolute, cb));
    } catch (error) {
      throw friendly(absolute, error);
    }
    return;
  }
  const entries = await call<SftpEntry[]>((cb) => session.readdir(absolute, cb));
  for (const entry of entries) {
    if (entry.filename === '.' || entry.filename === '..') continue;
    await removePath(session, `${absolute.replace(/\/+$/, '')}/${entry.filename}`);
  }
  try {
    await call<void>((cb) => session.rmdir(absolute, cb));
  } catch (error) {
    throw friendly(absolute, error);
  }
}

export async function renamePath(session: SftpSession, from: string, to: string): Promise<void> {
  try {
    await call<void>((cb) => session.rename(from, to, cb));
  } catch (error) {
    throw friendly(from, error);
  }
}
