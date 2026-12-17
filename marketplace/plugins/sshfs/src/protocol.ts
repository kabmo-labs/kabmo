/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The wire contract: what a mount is, what a remote entry is, and the limits
 * both halves enforce.
 *
 * One module for the facts both the browser bundle and the server bundle must
 * agree on. A cap stated in the transport and again in the editor drifts the
 * first time one changes; here it is stated once, imported by both.
 *
 * Validation is hand-rolled rather than a schema library: the shapes are small,
 * the messages are user-facing, and a plugin that added zod would install 6 MB
 * to check twelve strings.
 */

/** A text read is capped here; larger files use the streaming route. */
export const MAX_READ_BYTES = 4 * 1024 * 1024;

/** A text write over the RPC/HTTP route is capped here. */
export const MAX_WRITE_BYTES = 2 * 1024 * 1024;

/** One upload request carries this many raw bytes. */
export const UPLOAD_CHUNK_BYTES = 512 * 1024;

/** A directory listing stops here; the flag says it did. */
export const MAX_ENTRIES = 2000;

/** Hard cap on saved mounts per install. */
export const MAX_CONFIGS = 64;

/**
 * How long a connection with no operation and no open terminal is kept.
 *
 * Shorter than the remote's own idle timeout on purpose: a mount the user is
 * not touching should not hold a socket, an SFTP channel and a `sshd` process
 * on the server.
 */
export const IDLE_CLOSE_MS = 60_000;

/** SSH keepalives: three missed replies (45 s) is a dead transport. */
export const KEEPALIVE_INTERVAL_MS = 15_000;
export const KEEPALIVE_COUNT_MAX = 3;

/** The plugin's HTTP surface, relative to `/api/plugins/<id>/http`. */
export const ROUTES = {
  file: '/file',
  download: '/download',
  upload: '/upload',
  terminal: '/terminal/stream',
} as const;

export type FsKind = 'dir' | 'file' | 'link' | 'other';

export interface SshFsConfig {
  name: string;
  group?: string;
  host: string;
  user?: string;
  port?: number;
  root?: string;
  keyPath?: string;
}

export interface ConfigSecrets {
  password?: string;
  passphrase?: string;
}

/** A config as the browser sees it: no secret, plus liveness. */
export interface ConfigView extends SshFsConfig {
  connected: boolean;
  hasPassword: boolean;
}

export interface FsEntry {
  name: string;
  kind: FsKind;
  size: number;
  mtimeMs: number | null;
  mode: number | null;
}

export interface ListResult {
  path: string;
  entries: FsEntry[];
  truncated: boolean;
}

/** What a connect reports, and what the browser shows in its tabs. */
export interface MountInfo {
  name: string;
  root: string;
  user: string;
  host: string;
  port: number;
}

export interface TestResult {
  ok: boolean;
  latencyMs: number;
}

/** What a path is, with symlinks resolved by `stat` rather than `lstat`. */
export interface StatResult {
  path: string;
  kind: FsKind;
  size: number;
  mtimeMs: number | null;
}

export interface ImportResult {
  added: number;
  updated: number;
  configs: ConfigView[];
}

/** The agent-tool connection as the panel shows it: values for an external MCP config. */
export interface McpConfigView {
  serverName: string;
  configJson: string;
  tools: string[];
}

/** One realtime push: a config revision, or a mount's connection state. */
export type Signal =
  | { kind: 'revision'; revision: number }
  | { kind: 'state'; revision: number; name: string; connected: boolean; reason?: 'lost' };

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * The one boundary guard every JSON reader uses. Exported rather than repeated:
 * a second `isRecord` in the store would be a second answer to the same
 * question, and the two drift the first time one learns about arrays.
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function fail<T>(error: string): Result<T> {
  return { ok: false, error };
}

/** A trimmed label: mount and group names are free-form but bounded. */
function parseLabel(value: unknown, field: string): Result<string> {
  if (typeof value !== 'string') return fail(`${field} is required`);
  const trimmed = value.trim();
  if (!trimmed) return fail(`${field} is required`);
  if (trimmed.length > 100) return fail(`${field} must be at most 100 characters`);
  if (CONTROL_CHARS.test(trimmed)) return fail(`${field} cannot contain control characters`);
  return { ok: true, value: trimmed };
}

/** A POSIX path the server will hand to `open`/`stat`; NUL and newlines are out. */
export function parsePosixPath(value: unknown, field: string): Result<string> {
  if (typeof value !== 'string') return fail(`${field} must be a path`);
  if (!value) return fail(`${field} is required`);
  if (value.length > 1024) return fail(`${field} is too long`);
  if (/[\u0000\n]/.test(value)) return fail(`${field} cannot contain NUL or newline`);
  return { ok: true, value };
}

/**
 * One saved mount, validated. `host` is the host only: an `@` there is the
 * username in the wrong field, which produces a confusing auth failure instead
 * of a form error.
 */
export function parseConfig(value: unknown): Result<SshFsConfig> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail('config must be an object');
  const record = value as Record<string, unknown>;
  const name = parseLabel(record.name, 'Name');
  if (!name.ok) return name;

  if (typeof record.host !== 'string') return fail('Host is required');
  const host = record.host.trim();
  if (!host) return fail('Host is required');
  if (host.length > 255) return fail('Host must be at most 255 characters');
  if (/\s/.test(host)) return fail('Host cannot contain spaces');
  if (host.includes('@')) return fail('Put the username in the User field, not Host');

  const config: SshFsConfig = { name: name.value, host };

  if (record.group !== undefined && record.group !== '') {
    const group = parseLabel(record.group, 'Group');
    if (!group.ok) return group;
    config.group = group.value;
  }
  if (record.user !== undefined && record.user !== '') {
    if (typeof record.user !== 'string') return fail('User must be text');
    const user = record.user.trim();
    if (!user) return fail('User must not be empty');
    if (user.length > 128) return fail('User must be at most 128 characters');
    if (/\s/.test(user)) return fail('User cannot contain spaces');
    config.user = user;
  }
  if (record.port !== undefined && record.port !== null) {
    const port = record.port;
    if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
      return fail('Port must be a whole number between 1 and 65535');
    }
    config.port = port;
  }
  if (record.root !== undefined && record.root !== '') {
    const root = parsePosixPath(record.root, 'Root');
    if (!root.ok) return root;
    // `~` is resolved on the remote host at connect time: the home directory is
    // a fact only the server knows, and expanding it here would bake one
    // machine's home into a config other machines read.
    if (!(root.value.startsWith('/') || root.value === '~' || root.value.startsWith('~/'))) {
      return fail('Root must be an absolute path or start with ~/');
    }
    if (root.value.split('/').includes('..')) return fail('Root cannot contain ..');
    const collapsed = root.value.replace(/\/{2,}/g, '/').replace(/(.)\/+$/, '$1');
    config.root = collapsed === '' ? '/' : collapsed;
  }
  if (record.keyPath !== undefined && record.keyPath !== '') {
    const keyPath = parsePosixPath(record.keyPath, 'Key path');
    if (!keyPath.ok) return keyPath;
    config.keyPath = keyPath.value;
  }
  return { ok: true, value: config };
}

export function parseConfigs(value: unknown): Result<SshFsConfig[]> {
  if (!Array.isArray(value)) return fail('configs must be an array');
  if (value.length > MAX_CONFIGS) return fail(`at most ${MAX_CONFIGS} mounts are allowed`);
  const configs: SshFsConfig[] = [];
  for (const entry of value) {
    const parsed = parseConfig(entry);
    if (!parsed.ok) return parsed;
    if (configs.some((existing) => existing.name === parsed.value.name)) {
      return fail(`duplicate mount name "${parsed.value.name}"`);
    }
    configs.push(parsed.value);
  }
  return { ok: true, value: configs };
}

export function parseMountName(value: unknown): Result<string> {
  return parseLabel(value, 'Mount');
}

/** A relative path as the RPC accepts it: no traversal, no backslash. */
export function parseRelativePath(value: unknown): Result<string> {
  if (typeof value !== 'string') return fail('path must be text');
  if (value.length > 4096) return fail('path is too long');
  if (/[\u0000\n\\]/.test(value)) return fail('path cannot contain NUL, newline or backslash');
  const normalized = value.replace(/^\/+/, '').replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  const segments = normalized === '' ? [] : normalized.split('/');
  if (segments.includes('..')) return fail('path cannot traverse outside the mount root');
  if (segments.includes('.')) return fail('path cannot contain a . segment');
  return { ok: true, value: segments.join('/') };
}

export function parsePort(value: unknown): Result<number> {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 65535) {
    return fail('port must be a whole number between 1 and 65535');
  }
  return { ok: true, value };
}

export function parseSecret(value: unknown, field: string): Result<string | null> {
  if (value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return fail(`${field} must be text`);
  if (value.length > 512) return fail(`${field} must be at most 512 characters`);
  return { ok: true, value };
}
