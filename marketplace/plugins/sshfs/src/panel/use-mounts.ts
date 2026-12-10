/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The mount list and the actions on it.
 *
 * The server publishes a revision on every config or connection change; this
 * hook refetches on it rather than polling. That is what keeps a mount that
 * died in the background (`reason: 'lost'`) visible as disconnected without a
 * timer, and it is why the actions below do not each patch local state by hand.
 */

import { useEffect, useState } from 'preact/hooks';
import { useRealtime, useRpc, type PluginRpcOutcome } from '@kabmo-labs/kabmo-ui';
import type { ConfigView, ImportResult, Signal, SshFsConfig, TestResult } from '../protocol';

type ConfigsValue = { configs: ConfigView[] };

/** Strip the view-only fields before a save: the server validates what it stores. */
export function toConfigInput(view: ConfigView): SshFsConfig {
  return {
    name: view.name,
    host: view.host,
    ...(view.group ? { group: view.group } : {}),
    ...(view.user ? { user: view.user } : {}),
    ...(view.port ? { port: view.port } : {}),
    ...(view.root ? { root: view.root } : {}),
    ...(view.keyPath ? { keyPath: view.keyPath } : {}),
  };
}

export interface MountsHandle {
  configs: ConfigView[];
  error: string | null;
  busy: string | null;
  /** The latest realtime push, for a caller that reacts to a lost mount. */
  signal: Signal | null;
  refresh: () => Promise<void>;
  connect: (name: string) => Promise<string | null>;
  disconnect: (name: string) => Promise<string | null>;
  save: (configs: ConfigView[]) => Promise<string | null>;
  setPassword: (name: string, password: string | null) => Promise<string | null>;
  test: (config: SshFsConfig, password?: string | null) => Promise<{ ok: true; latencyMs: number } | { ok: false; error: string }>;
  exportConfigs: () => Promise<{ ok: true; json: string } | { ok: false; error: string }>;
  importConfigs: (raw: string) => Promise<string | null>;
}

export function useMounts(): MountsHandle {
  const list = useRpc<null, ConfigsValue>('configs_list');
  const connectRpc = useRpc<{ name: string }, { connected: boolean }>('mounts_connect');
  const disconnectRpc = useRpc<{ name: string }, { disconnected: boolean }>('mounts_disconnect');
  const saveRpc = useRpc<{ configs: SshFsConfig[] }, ConfigsValue>('configs_save');
  const secretRpc = useRpc<{ name: string; password: string | null }, { hasPassword: boolean }>('secrets_set');
  const testRpc = useRpc<{ name: string; config?: unknown; password?: string | null }, TestResult>('mounts_test');
  const exportRpc = useRpc<null, string>('configs_export');
  const importRpc = useRpc<{ configs: unknown }, ImportResult>('configs_import');
  const realtime = useRealtime<Signal>();

  const [configs, setConfigs] = useState<ConfigView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = async (): Promise<void> => {
    const outcome = await list.call(null);
    if (outcome.ok) {
      const value = outcome.value as ConfigsValue; // this plugin's own server shape
      setConfigs(value.configs);
      setError(null);
    } else {
      setError(outcome.error.message);
    }
  };

  useEffect(() => {
    void refresh();
  }, [realtime.value?.revision]);

  const messageOf = (outcome: PluginRpcOutcome): string | null =>
    outcome.ok ? null : outcome.error.message;

  const connect = async (name: string): Promise<string | null> => {
    setBusy(name);
    const outcome = await connectRpc.call({ name });
    setBusy(null);
    await refresh();
    return messageOf(outcome);
  };

  const disconnect = async (name: string): Promise<string | null> => {
    setBusy(name);
    const outcome = await disconnectRpc.call({ name });
    setBusy(null);
    await refresh();
    return messageOf(outcome);
  };

  const save = async (next: ConfigView[]): Promise<string | null> => {
    const outcome = await saveRpc.call({ configs: next.map(toConfigInput) });
    if (outcome.ok) {
      const value = outcome.value as ConfigsValue; // this plugin's own server shape
      setConfigs(value.configs);
      return null;
    }
    return outcome.error.message;
  };

  const setPassword = async (name: string, password: string | null): Promise<string | null> => {
    const outcome = await secretRpc.call({ name, password });
    return messageOf(outcome);
  };

  const test = async (
    config: SshFsConfig,
    password?: string | null,
  ): Promise<{ ok: true; latencyMs: number } | { ok: false; error: string }> => {
    const outcome = await testRpc.call({ name: config.name, config, ...(password !== undefined ? { password } : {}) });
    if (outcome.ok) return { ok: true, latencyMs: (outcome.value as TestResult).latencyMs };
    return { ok: false, error: outcome.error.message };
  };

  const exportConfigs = async (): Promise<{ ok: true; json: string } | { ok: false; error: string }> => {
    const outcome = await exportRpc.call(null);
    if (outcome.ok) return { ok: true, json: outcome.value as string };
    return { ok: false, error: outcome.error.message };
  };

  const importConfigs = async (raw: string): Promise<string | null> => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (cause) {
      return cause instanceof Error ? cause.message : String(cause);
    }
    const configs = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && 'configs' in parsed
        ? parsed.configs
        : null;
    if (!Array.isArray(configs)) return 'the file carries no configs array';
    const outcome = await importRpc.call({ configs });
    if (!outcome.ok) return outcome.error.message;
    await refresh();
    return null;
  };

  return {
    configs,
    error,
    busy,
    signal: realtime.value,
    refresh,
    connect,
    disconnect,
    save,
    setPassword,
    test,
    exportConfigs,
    importConfigs,
  };
}
