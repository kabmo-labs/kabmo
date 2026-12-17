/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The values an external agent needs to reach this plugin's MCP surface.
 *
 * Kabmo already injects the server into its own chats (`sshfs:files`); this is
 * for a standalone omp CLI or another harness whose config Kabmo does not own.
 * The paths are absolute on purpose: a launchd/GUI process does not have the
 * user's shell PATH, which is the exact environment where a bare `bun` failed.
 */

import { fileURLToPath } from 'node:url';
import { withToolchainPath } from '@kabmo-labs/kabmo-sdk';
import type { McpConfigView } from '../protocol';

/** The installed bundle, not the loader's temporary import copy. */
export function serverEntryPath(moduleUrl: string): string {
  const url = new URL(moduleUrl);
  const name = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
  if (/^\.server\.js\.load-\d+\.mjs$/.test(name)) {
    return fileURLToPath(new URL('./server.js', url));
  }
  return fileURLToPath(url);
}

/** The exact Bun runtime this server runs under, or a toolchain PATH lookup. */
export function resolveBunBin(
  execPath: string = process.execPath,
  lookup: (name: string) => string | null = (name) =>
    Bun.which(name, { PATH: withToolchainPath(Bun.env, process.platform).PATH ?? '' }),
): string {
  if (/(^|[\\/])bun(\.exe)?$/.test(execPath)) return execPath;
  return lookup('bun') ?? 'bun';
}

/** The `mcpServers` document an omp/Claude-style config accepts. */
export function mcpConfigText(entryPath: string, dataDir: string, bunBin: string): string {
  return `${JSON.stringify(
    {
      mcpServers: {
        sshfs: {
          command: bunBin,
          args: [entryPath, '--mcp'],
          env: { SSHFS_DATA_DIR: dataDir },
        },
      },
    },
    null,
    2,
  )}\n`;
}

export function mcpConfigView(
  entryPath: string,
  dataDir: string,
  bunBin: string,
  tools: readonly string[],
): McpConfigView {
  return {
    serverName: 'sshfs:files',
    configJson: mcpConfigText(entryPath, dataDir, bunBin),
    tools: [...tools],
  };
}
