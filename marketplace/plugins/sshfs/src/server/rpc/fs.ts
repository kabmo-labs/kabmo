/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Listing and the small mutating verbs.
 *
 * Reads and writes are NOT here: they move raw bytes, and the host's RPC route
 * caps a body at 1 MiB, so a 4 MiB file would be refused by the transport
 * before this code ever ran. Those live on the plugin's HTTP surface.
 */

import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';
import { MAX_ENTRIES, parseMountName, parseRelativePath, type ListResult, type StatResult } from '../../protocol';
import { joinRemote } from '../../paths';
import type { MountManager } from '../connection';
import { kindFromMode, listDir, mkdirp, removePath, renamePath, statPath } from '../sftp';

export interface FsRpcDeps {
  manager: MountManager;
}

function mountOf(value: unknown): string {
  const name = parseMountName(value);
  if (!name.ok) throw new Error(name.error);
  return name.value;
}

function relativeOf(value: unknown, field = 'path'): string {
  const path = parseRelativePath(value);
  if (!path.ok) throw new Error(`${field}: ${path.error}`);
  return path.value;
}

export function registerFsRpc(api: KabmoPluginApi, deps: FsRpcDeps): void {
  api.rpc.register<{ mount: string; path: string }, ListResult>('fs_list', {
    handler: async (input) => {
      const mount = mountOf(input.mount);
      const relative = relativeOf(input.path);
      return deps.manager.withSftp(mount, async (session, root) => {
        const entries = await listDir(session, joinRemote(root, relative));
        return {
          path: relative,
          entries: entries.slice(0, MAX_ENTRIES),
          truncated: entries.length > MAX_ENTRIES,
        };
      });
    },
  });

  api.rpc.register<{ mount: string; path: string }, StatResult>('fs_stat', {
    handler: async (input) => {
      const mount = mountOf(input.mount);
      const relative = relativeOf(input.path);
      return deps.manager.withSftp(mount, async (session, root) => {
        const attrs = await statPath(session, joinRemote(root, relative));
        return {
          path: relative,
          kind: kindFromMode(attrs.mode),
          size: attrs.size ?? 0,
          mtimeMs: attrs.mtime === undefined ? null : attrs.mtime * 1000,
        };
      });
    },
  });

  api.rpc.register<{ mount: string; path: string }, { created: boolean }>('fs_mkdir', {
    handler: async (input) => {
      const mount = mountOf(input.mount);
      const relative = relativeOf(input.path);
      if (relative === '') throw new Error('the mount root already exists');
      await deps.manager.withSftp(mount, async (session, root) => {
        await mkdirp(session, joinRemote(root, relative));
      });
      return { created: true };
    },
  });

  api.rpc.register<{ mount: string; path: string }, { removed: boolean }>('fs_delete', {
    handler: async (input) => {
      const mount = mountOf(input.mount);
      const relative = relativeOf(input.path);
      if (relative === '') throw new Error('refusing to delete the mount root');
      await deps.manager.withSftp(mount, async (session, root) => {
        await removePath(session, joinRemote(root, relative));
      });
      return { removed: true };
    },
  });

  api.rpc.register<{ mount: string; from: string; to: string }, { renamed: boolean }>('fs_rename', {
    handler: async (input) => {
      const mount = mountOf(input.mount);
      const from = relativeOf(input.from, 'from');
      const to = relativeOf(input.to, 'to');
      if (from === '') throw new Error('refusing to rename the mount root');
      if (to === '') throw new Error('refusing to rename onto the mount root');
      await deps.manager.withSftp(mount, async (session, root) => {
        await renamePath(session, joinRemote(root, from), joinRemote(root, to));
      });
      return { renamed: true };
    },
  });
}
