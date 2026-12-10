/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Terminal verbs: open a shell, type into it, resize it, close it.
 *
 * Output is NOT here. It is an ordered stream, and the plugin's realtime topic
 * carries a single value per publish — pushing terminal bytes through it loses
 * every chunk that lands between two frames. The browser reads
 * `/terminal/stream` (SSE) instead; these methods are the control plane.
 */

import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';
import { parseMountName } from '../../protocol';
import type { MountManager } from '../connection';
import type { ShellRegistry } from '../shell';

export interface TerminalRpcDeps {
  manager: MountManager;
  shells: ShellRegistry;
}

function sessionIdOf(value: unknown): string {
  if (typeof value !== 'string' || value === '') throw new Error('sessionId is required');
  return value;
}

function dimension(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 1000) {
    throw new Error(`${field} must be a whole number between 1 and 1000`);
  }
  return value;
}

export function registerTerminalRpc(api: KabmoPluginApi, deps: TerminalRpcDeps): void {
  api.rpc.register<{ mount: string; cols: number; rows: number }, { sessionId: string; root: string }>(
    'terminal_open',
    {
      handler: async (input) => {
        const mount = parseMountName(input.mount);
        if (!mount.ok) throw new Error(mount.error);
        const cols = dimension(input.cols, 'cols');
        const rows = dimension(input.rows, 'rows');
        return deps.manager.openShell(mount.value, cols, rows, deps.shells);
      },
    },
  );

  api.rpc.register<{ sessionId: string; data: string }, { written: boolean }>('terminal_write', {
    handler: (input) => {
      const sessionId = sessionIdOf(input.sessionId);
      if (typeof input.data !== 'string') throw new Error('data must be text');
      return { written: deps.shells.write(sessionId, input.data) };
    },
  });

  api.rpc.register<{ sessionId: string; cols: number; rows: number }, { resized: boolean }>(
    'terminal_resize',
    {
      handler: (input) => {
        const sessionId = sessionIdOf(input.sessionId);
        const cols = dimension(input.cols, 'cols');
        const rows = dimension(input.rows, 'rows');
        return { resized: deps.shells.resize(sessionId, cols, rows) };
      },
    },
  );

  api.rpc.register<{ sessionId: string }, { closed: boolean }>('terminal_close', {
    handler: (input) => ({ closed: deps.shells.close(sessionIdOf(input.sessionId)) }),
  });
}
