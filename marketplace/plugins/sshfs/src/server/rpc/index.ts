/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One registration entry for every RPC method the plugin answers.
 *
 * Split by surface — configs, filesystem, terminal — because a router file that
 * also held their bodies would be the plugin's largest module for no reason a
 * reader benefits from.
 */

import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';
import type { MountManager } from '../connection';
import type { ShellRegistry } from '../shell';
import type { ConfigStore } from '../store';
import { registerConfigRpc } from './configs';
import { registerFsRpc } from './fs';
import { registerMcpInfoRpc } from './mcp-info';
import { registerTerminalRpc } from './terminal';

export interface RpcDeps {
  store: ConfigStore;
  manager: MountManager;
  shells: ShellRegistry;
  dataDir: string;
  bump: () => void;
}

export function registerRpc(api: KabmoPluginApi, deps: RpcDeps): void {
  registerConfigRpc(api, { store: deps.store, manager: deps.manager, bump: deps.bump });
  registerFsRpc(api, { manager: deps.manager });
  registerTerminalRpc(api, { manager: deps.manager, shells: deps.shells });
  registerMcpInfoRpc(api, { dataDir: deps.dataDir });
}
