/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The agent's tool table: the same mounts the panel shows, reached headlessly.
 *
 * Arguments are validated here rather than trusted from the model: a missing
 * mount or an absolute path is refused with the reason, and that refusal is a
 * RESULT the agent reads. A tool that threw a transport error would look like a
 * broken server instead of a mistake it can correct.
 */

import {
  MAX_ENTRIES,
  MAX_READ_BYTES,
  MAX_WRITE_BYTES,
  parseMountName,
  parseRelativePath,
  type ConfigView,
} from '../protocol';
import { isBinaryBytes, joinRemote } from '../paths';
import { readFileBuffer, listDir, mkdirp, removePath, renamePath, writeFileBuffer } from './sftp';
import type { MountManager } from './connection';
import type { ConfigStore } from './store';

export interface ToolContext {
  store: ConfigStore;
  manager: MountManager;
}

export interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (context: ToolContext, args: Record<string, unknown>) => Promise<unknown>;
}

function mountArg(args: Record<string, unknown>): string {
  const name = parseMountName(args.mount);
  if (!name.ok) throw new Error(name.error);
  return name.value;
}

function pathArg(args: Record<string, unknown>, key = 'path'): string {
  const path = parseRelativePath(args[key] ?? '');
  if (!path.ok) throw new Error(`${key}: ${path.error}`);
  return path.value;
}

async function listMounts(context: ToolContext): Promise<ConfigView[]> {
  return context.store.views((name) => context.manager.isConnected(name));
}

const MOUNT_SCHEMA = { type: 'string', description: 'Mount name, as reported by sshfs_list.' };

export const TOOLS: readonly Tool[] = [
  {
    name: 'sshfs_list',
    description: 'List the configured SSH mounts and whether each is connected.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: (context) => listMounts(context),
  },
  {
    name: 'sshfs_ls',
    description: 'List a remote directory. Paths are relative to the mount root; "" is the root.',
    inputSchema: {
      type: 'object',
      properties: { mount: MOUNT_SCHEMA, path: { type: 'string', description: 'Root-relative directory.' } },
      required: ['mount'],
      additionalProperties: false,
    },
    run: async (context, args) => {
      const mount = mountArg(args);
      const relative = pathArg(args);
      return context.manager.withSftp(mount, async (session, root) => {
        const entries = await listDir(session, joinRemote(root, relative));
        return { path: relative, entries: entries.slice(0, MAX_ENTRIES), truncated: entries.length > MAX_ENTRIES };
      });
    },
  },
  {
    name: 'sshfs_read',
    description: 'Read a text file. Binary files are refused; use the panel to download those.',
    inputSchema: {
      type: 'object',
      properties: { mount: MOUNT_SCHEMA, path: { type: 'string' } },
      required: ['mount', 'path'],
      additionalProperties: false,
    },
    run: async (context, args) => {
      const mount = mountArg(args);
      const relative = pathArg(args);
      if (relative === '') throw new Error('a file path is required');
      return context.manager.withSftp(mount, async (session, root) => {
        const file = await readFileBuffer(session, joinRemote(root, relative), MAX_READ_BYTES);
        if (isBinaryBytes(file.buffer)) {
          throw new Error(`${relative}: binary file (${file.buffer.byteLength} bytes); refusing to return text`);
        }
        return {
          path: relative,
          content: new TextDecoder().decode(file.buffer),
          size: file.buffer.byteLength,
          mtimeMs: file.mtimeMs,
        };
      });
    },
  },
  {
    name: 'sshfs_write',
    description: 'Write text to a remote file, creating it and its parents when missing. Overwrites.',
    inputSchema: {
      type: 'object',
      properties: { mount: MOUNT_SCHEMA, path: { type: 'string' }, content: { type: 'string' } },
      required: ['mount', 'path', 'content'],
      additionalProperties: false,
    },
    run: async (context, args) => {
      const mount = mountArg(args);
      const relative = pathArg(args);
      if (relative === '') throw new Error('a file path is required');
      if (typeof args.content !== 'string') throw new Error('content must be text');
      const bytes = new TextEncoder().encode(args.content);
      if (bytes.byteLength > MAX_WRITE_BYTES) {
        throw new Error(`content is ${bytes.byteLength} bytes, over the ${MAX_WRITE_BYTES}-byte limit`);
      }
      return context.manager.withSftp(mount, async (session, root) => {
        const absolute = joinRemote(root, relative);
        const cut = absolute.lastIndexOf('/');
        if (cut > 0) await mkdirp(session, absolute.slice(0, cut));
        await writeFileBuffer(session, absolute, bytes);
        return { path: relative, written: bytes.byteLength };
      });
    },
  },
  {
    name: 'sshfs_mkdir',
    description: 'Create a remote directory, including any missing parents.',
    inputSchema: {
      type: 'object',
      properties: { mount: MOUNT_SCHEMA, path: { type: 'string' } },
      required: ['mount', 'path'],
      additionalProperties: false,
    },
    run: async (context, args) => {
      const mount = mountArg(args);
      const relative = pathArg(args);
      if (relative === '') throw new Error('a directory path is required');
      await context.manager.withSftp(mount, async (session, root) => {
        await mkdirp(session, joinRemote(root, relative));
      });
      return { path: relative, created: true };
    },
  },
  {
    name: 'sshfs_delete',
    description: 'Delete a remote file or directory recursively. The mount root cannot be deleted.',
    inputSchema: {
      type: 'object',
      properties: { mount: MOUNT_SCHEMA, path: { type: 'string' } },
      required: ['mount', 'path'],
      additionalProperties: false,
    },
    run: async (context, args) => {
      const mount = mountArg(args);
      const relative = pathArg(args);
      if (relative === '') throw new Error('refusing to delete the mount root');
      await context.manager.withSftp(mount, async (session, root) => {
        await removePath(session, joinRemote(root, relative));
      });
      return { path: relative, removed: true };
    },
  },
  {
    name: 'sshfs_rename',
    description: 'Move or rename a remote file or directory. Both paths are mount-relative.',
    inputSchema: {
      type: 'object',
      properties: { mount: MOUNT_SCHEMA, from: { type: 'string' }, to: { type: 'string' } },
      required: ['mount', 'from', 'to'],
      additionalProperties: false,
    },
    run: async (context, args) => {
      const mount = mountArg(args);
      const from = pathArg(args, 'from');
      const to = pathArg(args, 'to');
      if (from === '' || to === '') throw new Error('refusing to rename the mount root');
      await context.manager.withSftp(mount, async (session, root) => {
        await renamePath(session, joinRemote(root, from), joinRemote(root, to));
      });
      return { from, to, renamed: true };
    },
  },
];

export function toolNamed(name: string): Tool | undefined {
  return TOOLS.find((tool) => tool.name === name);
}
