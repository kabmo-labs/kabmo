/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The live-session reload sends omp 19.7.1's text-mode `/reload keep`: the
 * replacement for the retired `/reload-plugins`, which re-reads the same
 * plugin/skill sources without breaking the prompt cache.
 */

import { describe, expect, test } from 'bun:test';

import { RELOAD_PLUGINS_TIMEOUT_MS } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';
import { reloadChildPlugins, type ReloadPluginsHost } from './reload-plugins';

function makeHost(options: { alive?: boolean; ack?: unknown } = {}) {
  const calls: { command: Record<string, unknown>; timeoutMs?: number }[] = [];
  let resets = 0;
  const host = {
    isAlive: () => options.alive ?? true,
    idle: {
      reset: () => {
        resets += 1;
      },
    },
    proc: {
      async sendCommand(command: Record<string, unknown>, timeoutMs?: number) {
        calls.push({ command, timeoutMs });
        return options.ack ?? { agentInvoked: false };
      },
    },
  } as unknown as ReloadPluginsHost;
  return { host, calls, resets: () => resets };
}

describe('reloadChildPlugins', () => {
  test('sends the 19.7.1 /reload keep prompt with the reload timeout', async () => {
    const { host, calls, resets } = makeHost();

    await expect(reloadChildPlugins(host)).resolves.toBe(true);

    expect(calls).toEqual([
      { command: { type: 'prompt', message: '/reload keep' }, timeoutMs: RELOAD_PLUGINS_TIMEOUT_MS },
    ]);
    expect(resets()).toBe(1);
  });

  test('a dead child is not asked', async () => {
    const { host, calls } = makeHost({ alive: false });

    await expect(reloadChildPlugins(host)).resolves.toBe(false);
    expect(calls).toEqual([]);
  });

  test('a command that opened a turn is not reported as a reload', async () => {
    const { host } = makeHost({ ack: { agentInvoked: true } });

    await expect(reloadChildPlugins(host)).resolves.toBe(false);
  });
});
