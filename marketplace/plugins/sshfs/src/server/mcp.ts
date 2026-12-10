/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The MCP server an agent talks to — the same bundle as the plugin's server
 * half, run as `server.js --mcp`.
 *
 * The mounts live on disk under `SSHFS_DATA_DIR`, which is what lets this child
 * read the same records the panel wrote: Kabmo spawns a plugin MCP server with
 * no working directory, so an inherited cwd would be the agent's, not the
 * plugin's.
 */

import type { ConfigStore } from './store';
import type { MountManager } from './connection';
import { TOOLS, toolNamed } from './mcp-tools';

export interface JsonRpcReply {
  jsonrpc: '2.0';
  id: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface McpContext {
  store: ConfigStore;
  manager: MountManager;
}

/** Handle one frame; exported so a test can drive the protocol in-process. */
export async function handleRpcFrame(context: McpContext, frame: unknown): Promise<JsonRpcReply | null> {
  const request = (frame ?? {}) as Record<string, unknown>;
  const id = request.id ?? null;
  const method = typeof request.method === 'string' ? request.method : '';
  const isNotification = request.id === undefined;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'sshfs', version: '1.0.0' },
      },
    };
  }
  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: TOOLS.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        })),
      },
    };
  }
  if (method === 'tools/call') {
    const params = (request.params ?? {}) as Record<string, unknown>;
    const name = typeof params.name === 'string' ? params.name : '';
    const tool = toolNamed(name);
    if (!tool) return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool "${name}".` } };
    const args = (params.arguments ?? {}) as Record<string, unknown>;
    try {
      const value = await tool.run(context, args);
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }], isError: false },
      };
    } catch (cause) {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ ok: false, message: cause instanceof Error ? cause.message : String(cause) }),
            },
          ],
          isError: true,
        },
      };
    }
  }
  if (method === 'notifications/initialized' || method === 'initialized') return null;
  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  return isNotification ? null : { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown method "${method}".` } };
}

/** Serve stdio, newline-delimited, until the client closes it. */
export async function runMcpServer(context: McpContext): Promise<void> {
  let buffer = '';
  const write = (reply: JsonRpcReply | null) => {
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
  };
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let frame: unknown;
      try {
        frame = JSON.parse(trimmed);
      } catch {
        write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error.' } });
        continue;
      }
      void handleRpcFrame(context, frame).then(write);
    }
  });
  const { promise, resolve } = Promise.withResolvers<void>();
  process.stdin.on('end', resolve);
  process.stdin.on('close', resolve);
  await promise;
}

