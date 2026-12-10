/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The plugin's durable state: mounts, their secrets, and the host keys it has
 * seen, as JSON files under Kabmo's data directory.
 *
 * Files rather than the host's key/value store because the MCP child is a
 * SEPARATE process: it is spawned with only an environment variable, so a
 * record living in Kabmo's SQLite would be invisible to the agent tool surface.
 * One directory handed over in `SSHFS_DATA_DIR` is the one answer both halves
 * can read.
 *
 * Writes are atomic (temp file, then rename) and the secrets file is `0600`:
 * a mount that is half-written after a crash would otherwise fail to parse and
 * read as "no mounts" — the one failure a user would fix by re-entering a
 * password.
 */

import { chmod, mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import {
  MAX_CONFIGS,
  isPlainObject,
  parseConfig,
  parseConfigs,
  type ConfigSecrets,
  type ConfigView,
  type SshFsConfig,
} from '../protocol';

export interface StoreSnapshot {
  configs: SshFsConfig[];
  secrets: Record<string, ConfigSecrets>;
  hostKeys: Record<string, string>;
}

const CONFIGS_FILE = 'configs.json';
const SECRETS_FILE = 'secrets.json';
const HOSTS_FILE = 'hostKeys.json';

export class StoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoreError';
  }
}

async function readJson<T>(path: string, fallback: T): Promise<T> {
  const file = Bun.file(path);
  if (!(await file.exists())) return fallback;
  try {
    return (await file.json()) as T;
  } catch (error) {
    throw new StoreError(
      `${path} is not readable JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function writeJson(path: string, value: unknown, mode?: number): Promise<void> {
  const temporary = `${path}.tmp`;
  await Bun.write(temporary, `${JSON.stringify(value, null, 2)}\n`);
  if (mode !== undefined) await chmod(temporary, mode);
  await rename(temporary, path);
}

function parseSecrets(value: unknown): Record<string, ConfigSecrets> {
  const out: Record<string, ConfigSecrets> = {};
  if (!isPlainObject(value)) return out;
  for (const [name, raw] of Object.entries(value)) {
    if (!isPlainObject(raw)) continue;
    const entry: ConfigSecrets = {};
    if (typeof raw.password === 'string') entry.password = raw.password.slice(0, 512);
    if (typeof raw.passphrase === 'string') entry.passphrase = raw.passphrase.slice(0, 512);
    out[name] = entry;
  }
  return out;
}

function parseHostKeys(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isPlainObject(value)) return out;
  for (const [target, fingerprint] of Object.entries(value)) {
    if (typeof fingerprint === 'string') out[target] = fingerprint;
  }
  return out;
}

/** A config as the browser sees it: no secret material, plus liveness. */
export function toView(config: SshFsConfig, secrets: ConfigSecrets | undefined, connected: boolean): ConfigView {
  return { ...config, connected, hasPassword: typeof secrets?.password === 'string' };
}

export class ConfigStore {
  constructor(readonly dir: string) {}

  private async ready(): Promise<void> {
    await mkdir(this.dir, { recursive: true });
  }

  async load(): Promise<StoreSnapshot> {
    await this.ready();
    const configsRaw = await readJson<unknown>(join(this.dir, CONFIGS_FILE), { configs: [] });
    const configs = parseConfigs(isPlainObject(configsRaw) ? configsRaw.configs ?? [] : []);
    return {
      configs: configs.ok ? configs.value : [],
      secrets: parseSecrets(await readJson<unknown>(join(this.dir, SECRETS_FILE), {})),
      hostKeys: parseHostKeys(await readJson<unknown>(join(this.dir, HOSTS_FILE), {})),
    };
  }

  async saveConfigs(configs: SshFsConfig[]): Promise<SshFsConfig[]> {
    const parsed = parseConfigs(configs);
    if (!parsed.ok) throw new StoreError(parsed.error);
    const secrets = parseSecrets(await readJson<unknown>(join(this.dir, SECRETS_FILE), {}));
    const kept: Record<string, ConfigSecrets> = {};
    for (const config of parsed.value) {
      const entry = secrets[config.name];
      if (entry !== undefined) kept[config.name] = entry;
    }
    await this.ready();
    await writeJson(join(this.dir, CONFIGS_FILE), { version: 1, configs: parsed.value });
    if (Object.keys(kept).length !== Object.keys(secrets).length) {
      await writeJson(join(this.dir, SECRETS_FILE), kept, 0o600);
    }
    return parsed.value;
  }

  async views(connected: (name: string) => boolean): Promise<ConfigView[]> {
    const snapshot = await this.load();
    return snapshot.configs.map((config) =>
      toView(config, snapshot.secrets[config.name], connected(config.name)),
    );
  }

  async setPassword(name: string, password: string | null): Promise<boolean> {
    const snapshot = await this.load();
    if (!snapshot.configs.some((config) => config.name === name)) {
      throw new StoreError(`no mount named "${name}"`);
    }
    const entry = snapshot.secrets[name] ?? {};
    if (password === null) delete entry.password;
    else entry.password = password;
    if (entry.password === undefined && entry.passphrase === undefined) delete snapshot.secrets[name];
    else snapshot.secrets[name] = entry;
    await this.ready();
    await writeJson(join(this.dir, SECRETS_FILE), snapshot.secrets, 0o600);
    return entry.password !== undefined;
  }

  /** Merge mounts by name: same name replaces, new names append. */
  async importConfigs(entries: unknown[]): Promise<{ added: number; updated: number; configs: SshFsConfig[] }> {
    if (entries.length > MAX_CONFIGS) throw new StoreError(`at most ${MAX_CONFIGS} mounts are allowed`);
    const snapshot = await this.load();
    const next = new Map(snapshot.configs.map((config) => [config.name, config]));
    let added = 0;
    let updated = 0;
    for (const raw of entries) {
      if (!isPlainObject(raw)) throw new StoreError('an imported mount is not an object');
      const parsed = parseConfig(raw);
      if (!parsed.ok) throw new StoreError(parsed.error);
      const had = next.has(parsed.value.name);
      next.set(parsed.value.name, parsed.value);
      if (had) updated += 1;
      else added += 1;
      if (isPlainObject(raw.secrets)) {
        const secret: ConfigSecrets = {};
        if (typeof raw.secrets.password === 'string') secret.password = raw.secrets.password.slice(0, 512);
        if (typeof raw.secrets.passphrase === 'string') secret.passphrase = raw.secrets.passphrase.slice(0, 512);
        if (secret.password !== undefined || secret.passphrase !== undefined) {
          snapshot.secrets[parsed.value.name] = secret;
        }
      }
    }
    const configs = await this.saveConfigs([...next.values()]);
    await writeJson(join(this.dir, SECRETS_FILE), snapshot.secrets, 0o600);
    return { added, updated, configs };
  }

  /** Every mount WITH its secrets — the export format is a credentials file. */
  async exportAll(): Promise<string> {
    const snapshot = await this.load();
    return `${JSON.stringify(
      {
        version: 1,
        configs: snapshot.configs.map((config) => ({
          ...config,
          ...(snapshot.secrets[config.name] ? { secrets: snapshot.secrets[config.name] } : {}),
        })),
      },
      null,
      2,
    )}\n`;
  }

  async hostKey(target: string): Promise<string | undefined> {
    const snapshot = await this.load();
    return snapshot.hostKeys[target];
  }

  async rememberHostKey(target: string, fingerprint: string): Promise<void> {
    const snapshot = await this.load();
    if (snapshot.hostKeys[target] === fingerprint) return;
    snapshot.hostKeys[target] = fingerprint;
    await this.ready();
    await writeJson(join(this.dir, HOSTS_FILE), snapshot.hostKeys);
  }
}
