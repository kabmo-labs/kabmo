/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The mount, secret and connection methods the browser calls.
 *
 * A refusal is thrown with the message the user must read ("no mount named
 * prod", "authentication failed …"); the host turns it into
 * `{ ok: false, error }` at HTTP 200, so these strings are the panel's copy.
 */

import type { KabmoPluginApi } from '@kabmo-labs/kabmo-sdk';
import {
  parseConfig,
  parseConfigs,
  parseMountName,
  parseSecret,
  type ConfigView,
  type ImportResult,
  type SshFsConfig,
  type TestResult,
} from '../../protocol';
import { hostTarget, probeMount } from '../ssh';
import type { MountManager } from '../connection';
import type { ConfigStore } from '../store';

export interface ConfigRpcDeps {
  store: ConfigStore;
  manager: MountManager;
  /** Announce that configs or connection state changed. */
  bump: () => void;
}

async function views(deps: ConfigRpcDeps): Promise<ConfigView[]> {
  return deps.store.views((name) => deps.manager.isConnected(name));
}

export function registerConfigRpc(api: KabmoPluginApi, deps: ConfigRpcDeps): void {
  api.rpc.register<null, { configs: ConfigView[] }>('configs_list', {
    handler: async () => ({ configs: await views(deps) }),
  });

  api.rpc.register<{ configs: unknown }, { configs: ConfigView[] }>('configs_save', {
    handler: async ({ configs }) => {
      const parsed = parseConfigs(configs);
      if (!parsed.ok) throw new Error(parsed.error);
      await deps.store.saveConfigs(parsed.value);
      deps.bump();
      return { configs: await views(deps) };
    },
  });

  api.rpc.register<{ configs: unknown }, ImportResult>('configs_import', {
    handler: async ({ configs }) => {
      if (!Array.isArray(configs)) throw new Error('configs must be an array');
      const result = await deps.store.importConfigs(configs);
      deps.bump();
      return { ...result, configs: await views(deps) };
    },
  });

  api.rpc.register<null, string>('configs_export', {
    handler: () => deps.store.exportAll(),
  });

  api.rpc.register<{ name: string; password: string | null }, { hasPassword: boolean }>('secrets_set', {
    handler: async (input) => {
      const name = parseMountName(input.name);
      if (!name.ok) throw new Error(name.error);
      const password = parseSecret(input.password, 'Password');
      if (!password.ok) throw new Error(password.error);
      const hasPassword = await deps.store.setPassword(name.value, password.value);
      deps.bump();
      return { hasPassword };
    },
  });

  api.rpc.register<{ name: string }, { connected: boolean; root: string; user: string; host: string; port: number }>(
    'mounts_connect',
    {
      handler: async ({ name }) => {
        const mount = parseMountName(name);
        if (!mount.ok) throw new Error(mount.error);
        const info = await deps.manager.connect(mount.value);
        deps.bump();
        return { connected: true, ...info };
      },
    },
  );

  api.rpc.register<{ name: string }, { disconnected: boolean }>('mounts_disconnect', {
    handler: async ({ name }) => {
      const mount = parseMountName(name);
      if (!mount.ok) throw new Error(mount.error);
      const disconnected = await deps.manager.disconnect(mount.value);
      deps.bump();
      return { disconnected };
    },
  });

  api.rpc.register<
    { name: string; config?: unknown; password?: string | null },
    TestResult
  >('mounts_test', {
    handler: async (input) => {
      const snapshot = await deps.store.load();
      let config: SshFsConfig;
      let password: string | undefined;

      if (input.config !== undefined) {
        const parsed = parseConfig(input.config);
        if (!parsed.ok) throw new Error(parsed.error);
        config = parsed.value;
        if (input.password !== undefined && input.password !== null) {
          const secret = parseSecret(input.password, 'Password');
          if (!secret.ok) throw new Error(secret.error);
          password = secret.value ?? undefined;
        } else if (input.password === undefined) {
          password = snapshot.secrets[config.name]?.password;
        }
      } else {
        const name = parseMountName(input.name);
        if (!name.ok) throw new Error(name.error);
        const saved = snapshot.configs.find((entry) => entry.name === name.value);
        if (!saved) throw new Error(`no mount named "${name.value}"`);
        config = saved;
        password = snapshot.secrets[config.name]?.password;
      }

      const passphrase = snapshot.secrets[config.name]?.passphrase;
      const latencyMs = await probeMount(
        { config, secrets: { ...(password ? { password } : {}), ...(passphrase ? { passphrase } : {}) } },
        snapshot.hostKeys[hostTarget(config)],
      );
      return { ok: true, latencyMs };
    },
  });
}
