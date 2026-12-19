/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Stats server half's idle contract: no watcher means no timer and no
 * settings read. A sampler that reads SQLite or walks the process table for a
 * panel nobody opened is the idle cost this loop exists to avoid.
 */

import { afterEach, describe, expect, test, vi } from 'bun:test';
import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';

import plugin from './server';

function harness() {
  const rpc = new Map<string, { handler: (input?: unknown) => unknown }>();
  const published: unknown[] = [];
  const disposers: Array<() => void | Promise<void>> = [];
  const services: Array<{ start: () => void }> = [];
  let settingsReads = 0;
  const api = {
    pluginId: 'stats',
    log: { debug() {}, info() {}, warn() {}, error() {} },
    realtime: {
      seed() {},
      publish(value: unknown) {
        published.push(value);
      },
      current: () => published.at(-1),
    },
    rpc: {
      register(method: string, definition: { handler: (input?: unknown) => unknown }) {
        rpc.set(method, definition);
        return () => {};
      },
    },
    http: { route() {} },
    background: {
      service(_id: string, service: { start: () => void }) {
        services.push(service);
      },
      schedule() {},
    },
    settings: {
      async readOne() {
        settingsReads += 1;
        return undefined;
      },
      subscribe() {},
    },
    events: { emit() {}, on() {} },
    onDispose(hook: () => void | Promise<void>) {
      disposers.push(hook);
    },
  } as unknown as KabmoPluginApi;
  plugin(api);
  return {
    rpc,
    published,
    services,
    get settingsReads() {
      return settingsReads;
    },
    async dispose() {
      for (const hook of disposers) await hook();
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the stats server half while idle', () => {
  test('starts the sampler without scheduling a timer or reading settings', async () => {
    vi.useFakeTimers();
    const h = harness();
    for (const service of h.services) service.start();
    await Promise.resolve();
    await Promise.resolve();

    vi.advanceTimersByTime(60_000);
    expect(h.settingsReads).toBe(0);
    expect(h.published).toHaveLength(0);
    await h.dispose();
  });

  test('watch answers the armed count and unwatch returns to zero', async () => {
    const h = harness();
    for (const service of h.services) service.start();
    const watch = h.rpc.get('watch');
    const unwatch = h.rpc.get('unwatch');
    if (!watch || !unwatch) throw new Error('watch handlers were not registered');

    expect(watch.handler()).toEqual({ watching: 1 });
    expect(unwatch.handler()).toEqual({ watching: 0 });
    await h.dispose();
  });
});
