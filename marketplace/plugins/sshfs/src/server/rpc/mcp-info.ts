/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's "how does an agent reach this?" readout.
 *
 * Inside Kabmo the server is delivered automatically; outside Kabmo the user
 * copies one JSON document. Keeping the config construction on the server is
 * what makes the paths match the installed plugin and the running Bun.
 */

import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';
import type { McpConfigView } from '../../protocol';
import { mcpConfigView, resolveBunBin, serverEntryPath } from '../mcp-config';
import { TOOLS } from '../mcp-tools';

export interface McpInfoRpcDeps {
  dataDir: string;
}

export function registerMcpInfoRpc(api: KabmoPluginApi, deps: McpInfoRpcDeps): void {
  api.rpc.register<null, McpConfigView>('mcp_config', {
    handler: async () =>
      mcpConfigView(
        serverEntryPath(import.meta.url),
        deps.dataDir,
        resolveBunBin(),
        TOOLS.map((tool) => tool.name),
      ),
  });
}
