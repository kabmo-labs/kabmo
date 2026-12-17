/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The server half: the mount records, one connection manager, the RPC surface,
 * the plugin's HTTP surface, and the agent's MCP server.
 *
 * The MCP bootstrap lives here because `dist/server.js` is the only file built
 * for Bun and spawned as a process. `import.meta.main` keeps the two uses
 * apart: Kabmo IMPORTS this module as a factory, an MCP client RUNS it with
 * `--mcp`. Without the guard, importing the plugin would start a stdio server
 * on Kabmo's own stdin.
 */

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';
import type { Signal } from './protocol';
import { MountManager } from './server/connection';
import { runMcpServer } from './server/mcp';
import { registerRpc } from './server/rpc/index';
import { ShellRegistry } from './server/shell';
import { ConfigStore } from './server/store';
import { registerTransport } from './server/transport';

if (import.meta.main && Bun.argv.includes('--mcp')) {
  const dataDir = Bun.env.SSHFS_DATA_DIR;
  if (!dataDir) {
    // Loud, because an empty mount list is worse than a refusal: an agent
    // pointed at the wrong directory would report that nothing is configured.
    process.stderr.write('sshfs: SSHFS_DATA_DIR is required when running as an MCP server.\n');
    process.exit(2);
  }
  const store = new ConfigStore(dataDir);
  const manager = new MountManager(store, () => undefined);
  try {
    await runMcpServer({ store, manager });
  } finally {
    await manager.closeAll();
  }
}

export default function plugin(api: KabmoPluginApi): void {
  const dir = join(api.paths.dataDir, api.pluginId);
  let revision = 0;
  const publish = (event: Omit<Signal, 'revision'>): void => {
    revision += 1;
    api.realtime.publish({ revision, ...event } as Signal);
  };
  // Seed a value so a panel that mounts before the first change still has one;
  // `useRealtime` hands `undefined` to a component that expects a shape.
  api.realtime.seed({ kind: 'revision', revision: 0 } satisfies Signal);

  const store = new ConfigStore(dir);
  const manager = new MountManager(store, (state) => publish({ kind: 'state', ...state }));
  const shells = new ShellRegistry();

  registerRpc(api, {
    store,
    manager,
    shells,
    dataDir: dir,
    bump: () => publish({ kind: 'revision' }),
  });
  registerTransport(api, { manager, shells });

  api.mcp.register({
    id: 'files',
    transport: 'stdio',
    command: Bun.which('bun') ?? 'bun',
    args: [fileURLToPath(import.meta.url), '--mcp'],
    env: { SSHFS_DATA_DIR: dir },
  });

  api.onDispose(async () => {
    shells.closeAll();
    await manager.closeAll();
  });

  api.log.info('SSH FS ready', { dir });
}
