/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The pieces both halves of the native MCP config module need: the file shape,
 * the name grammar, the user-scope path, and the string-list reader. Split out
 * so the reader (`mcp.ts`) and the writer (`mcp-write.ts`) depend on one
 * definition instead of on each other.
 */

import { join } from 'path';
import { getAgentDir } from '@kabmo-labs/kabmo-omp/paths';

export const MAX_MCP_CONFIG_BYTES = 512 * 1024;

/**
 * omp's own server-name grammar (19.8.1): one or more word/dot/colon/hyphen
 * tokens joined by single spaces, capped at 100 characters. The pattern mirrors
 * `mcp-schema.json`'s `propertyNames.pattern`, whose `(?![\s\S])` rejects a
 * trailing newline that `$` would accept.
 */
export const SERVER_NAME = /^[A-Za-z0-9_.:-]+(?: [A-Za-z0-9_.:-]+)*(?![\s\S])/;
export const SERVER_NAME_MAX_LENGTH = 100;

/** Whether `name` is a server name omp's `mcp.json` schema accepts. */
export function isValidServerName(name: string): boolean {
  return name.length <= SERVER_NAME_MAX_LENGTH && SERVER_NAME.test(name);
}

export type McpServer = Record<string, unknown>;
export type McpFile = Record<string, unknown> & {
  mcpServers?: Record<string, McpServer>;
  disabledServers?: string[];
  enabledServers?: string[];
};

/** The user-scope file omp reads: `~/.omp/agent/mcp.json`. */
export function userMcpConfigPath(): string {
  return join(getAgentDir(), 'mcp.json');
}

/** The string members of a list-shaped value, ignoring everything else. */
export function stringsIn(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}
