/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * SFTP operations against a virtual session: the caps, the recursion and the
 * mode mapping. The real transport is `ssh2`; these rules are this module's,
 * so they are tested without a server.
 */

import { describe, expect, test } from 'bun:test';

import {
  kindFromMode,
  listDir,
  mkdirp,
  readFileBuffer,
  removePath,
  renamePath,
  writeFileBuffer,
  type SftpAttrs,
  type SftpEntry,
  type SftpReadStream,
  type SftpSession,
  type SftpWriteStream,
} from './sftp';

function codeError(code: number): Error & { code: number } {
  return Object.assign(new Error(`sftp ${code}`), { code });
}

function parent(path: string): string {
  const cut = path.lastIndexOf('/');
  return cut <= 0 ? '/' : path.slice(0, cut);
}

class FakeSession implements SftpSession {
  readonly dirs = new Set<string>(['/']);
  readonly files = new Map<string, Uint8Array>();

  addDir(path: string): void {
    const parts = path.split('/').filter(Boolean);
    let current = '';
    for (const part of parts) {
      current = `${current}/${part}`;
      this.dirs.add(current);
    }
  }

  addFile(path: string, content: string): void {
    this.addDir(parent(path));
    this.files.set(path, new TextEncoder().encode(content));
  }

  readdir(path: string, callback: (error: Error | null | undefined, list: SftpEntry[]) => void): void {
    if (!this.dirs.has(path)) {
      callback(codeError(2), []);
      return;
    }
    const list: SftpEntry[] = [{ filename: '.', attrs: { mode: 0o040755 } }, { filename: '..', attrs: { mode: 0o040755 } }];
    for (const dir of this.dirs) {
      if (dir !== path && parent(dir) === path) list.push({ filename: dir.slice(dir.lastIndexOf('/') + 1), attrs: { mode: 0o040755 } });
    }
    for (const [file, data] of this.files) {
      if (parent(file) === path) {
        list.push({ filename: file.slice(file.lastIndexOf('/') + 1), attrs: { mode: 0o100644, size: data.byteLength, mtime: 1700000000 } });
      }
    }
    callback(null, list);
  }

  stat(path: string, callback: (error: Error | null | undefined, attrs: SftpAttrs) => void): void {
    const file = this.files.get(path);
    if (file) {
      callback(null, { mode: 0o100644, size: file.byteLength, mtime: 1700000000 });
      return;
    }
    if (this.dirs.has(path)) {
      callback(null, { mode: 0o040755 });
      return;
    }
    callback(codeError(2), {});
  }

  lstat(path: string, callback: (error: Error | null | undefined, attrs: SftpAttrs) => void): void {
    this.stat(path, callback);
  }

  mkdir(path: string, callback: (error?: Error | null) => void): void {
    if (this.dirs.has(path)) callback(new Error('exists'));
    else {
      this.dirs.add(path);
      callback(null);
    }
  }

  unlink(path: string, callback: (error?: Error | null) => void): void {
    if (!this.files.delete(path)) callback(codeError(2));
    else callback(null);
  }

  rmdir(path: string, callback: (error?: Error | null) => void): void {
    if (!this.dirs.delete(path)) callback(codeError(2));
    else callback(null);
  }

  rename(from: string, to: string, callback: (error?: Error | null) => void): void {
    const file = this.files.get(from);
    if (file) {
      this.files.delete(from);
      this.files.set(to, file);
      callback(null);
      return;
    }
    if (this.dirs.has(from)) {
      this.dirs.add(to);
      callback(null);
      return;
    }
    callback(codeError(2));
  }

  createReadStream(path: string): SftpReadStream {
    const data = this.files.get(path);
    type Handler = (value?: unknown) => void;
    const handlers = { data: [] as Array<(chunk: Uint8Array) => void>, end: [] as Handler[], error: [] as Array<(error: Error) => void> };
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      queueMicrotask(() => {
        if (!data) {
          for (const handler of handlers.error) handler(codeError(2));
          return;
        }
        for (const handler of handlers.data) handler(data);
        for (const handler of handlers.end) handler();
      });
    };
    const stream = {
      on(event: string, listener: (value?: never) => void): void {
        if (event === 'data') {
          handlers.data.push(listener as unknown as (chunk: Uint8Array) => void);
          start();
        } else if (event === 'error') handlers.error.push(listener as unknown as (error: Error) => void);
        else handlers.end.push(listener as unknown as Handler);
      },
      destroy(): void {
        // The fake has no in-flight state to release.
      },
    };
    return stream as unknown as SftpReadStream;
  }

  createWriteStream(path: string, _options?: { flags?: string; mode?: number; start?: number }): SftpWriteStream {
    const chunks: Uint8Array[] = [];
    type Handler = (value?: unknown) => void;
    const handlers = { end: [] as Handler[], error: [] as Array<(error: Error) => void> };
    const owner = this;
    const stream = {
      on(event: string, listener: (value?: never) => void): void {
        if (event === 'error') handlers.error.push(listener as unknown as (error: Error) => void);
        else handlers.end.push(listener as unknown as Handler);
      },
      write(chunk: Uint8Array): boolean {
        chunks.push(chunk);
        return true;
      },
      end(): void {
        queueMicrotask(() => {
          const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
          const out = new Uint8Array(total);
          let offset = 0;
          for (const chunk of chunks) {
            out.set(chunk, offset);
            offset += chunk.byteLength;
          }
          owner.files.set(path, out);
          for (const handler of handlers.end) handler();
        });
      },
    };
    return stream as unknown as SftpWriteStream;
  }
}

describe('kindFromMode', () => {
  test('maps the POSIX type bits', () => {
    expect(kindFromMode(0o040755)).toBe('dir');
    expect(kindFromMode(0o100644)).toBe('file');
    expect(kindFromMode(0o120777)).toBe('link');
    expect(kindFromMode(undefined)).toBe('file');
  });
});

describe('listDir', () => {
  test('drops dot entries and reports kind, size and mtime in ms', async () => {
    const session = new FakeSession();
    session.addFile('/root/src/app.ts', 'console.log(1)');
    session.addDir('/root/src/nested');
    const entries = await listDir(session, '/root/src');
    expect(entries.find((entry) => entry.name === '.')).toBeUndefined();
    const file = entries.find((entry) => entry.name === 'app.ts');
    expect(file?.kind).toBe('file');
    expect(file?.mtimeMs).toBe(1_700_000_000_000);
    expect(entries.find((entry) => entry.name === 'nested')?.kind).toBe('dir');
  });
});

describe('readFileBuffer', () => {
  test('refuses before reading when the size is over the cap', async () => {
    const session = new FakeSession();
    session.addFile('/root/big.txt', '0123456789');
    await expect(readFileBuffer(session, '/root/big.txt', 5)).rejects.toThrow('over the 5-byte limit');
  });

  test('reads the bytes with their mtime', async () => {
    const session = new FakeSession();
    session.addFile('/root/a.txt', 'hello');
    const file = await readFileBuffer(session, '/root/a.txt', 1024);
    expect(new TextDecoder().decode(file.buffer)).toBe('hello');
    expect(file.mtimeMs).toBe(1_700_000_000_000);
  });
});

describe('writes and mutations', () => {
  test('writeFileBuffer replaces the contents', async () => {
    const session = new FakeSession();
    session.addFile('/root/a.txt', 'old');
    await writeFileBuffer(session, '/root/a.txt', new TextEncoder().encode('new value'));
    expect(new TextDecoder().decode(session.files.get('/root/a.txt'))).toBe('new value');
  });

  test('mkdirp creates missing parents and leaves existing ones alone', async () => {
    const session = new FakeSession();
    await mkdirp(session, '/root/a/b/c');
    expect(session.dirs.has('/root/a/b/c')).toBe(true);
    await mkdirp(session, '/root/a/b/c');
    expect(session.dirs.has('/root/a/b/c')).toBe(true);
  });

  test('removePath deletes a directory recursively', async () => {
    const session = new FakeSession();
    session.addFile('/root/dir/a.txt', 'a');
    session.addFile('/root/dir/nested/b.txt', 'b');
    await removePath(session, '/root/dir');
    expect(session.dirs.has('/root/dir')).toBe(false);
    expect(session.files.has('/root/dir/a.txt')).toBe(false);
    expect(session.files.has('/root/dir/nested/b.txt')).toBe(false);
  });

  test('renamePath moves a file', async () => {
    const session = new FakeSession();
    session.addFile('/root/a.txt', 'a');
    await renamePath(session, '/root/a.txt', '/root/b.txt');
    expect(session.files.has('/root/a.txt')).toBe(false);
    expect(session.files.has('/root/b.txt')).toBe(true);
  });
});
