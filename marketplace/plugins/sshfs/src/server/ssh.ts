/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Opening one SSH client, and the trust decision that comes with it.
 *
 * The key fingerprint is checked on EVERY connection against the one recorded
 * on first use (TOFU). A mismatch refuses the connection and names both
 * fingerprints, because the alternative — `ssh2`'s default, which verifies
 * nothing — is a mount that silently accepts whatever answers on that address.
 */

import { Client, type ConnectConfig, type SFTPWrapper } from 'ssh2';
import { createHash } from 'node:crypto';
import {
  KEEPALIVE_COUNT_MAX,
  KEEPALIVE_INTERVAL_MS,
  type ConfigSecrets,
  type SshFsConfig,
} from '../protocol';

export const READY_TIMEOUT_MS = 20_000;

export interface AuthSource {
  config: SshFsConfig;
  secrets: ConfigSecrets;
}

/** `SHA256:<base64>` — the fingerprint format `ssh-keygen -l` prints. */
export function fingerprintOf(key: Uint8Array): string {
  return `SHA256:${createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`;
}

export function hostTarget(config: SshFsConfig): string {
  return `${config.host}:${config.port ?? 22}`;
}

function describeConnectError(error: Error, auth: AuthSource): Error {
  const message = error.message;
  if (/authentication methods failed|All configured authentication methods failed/i.test(message)) {
    const methods = [
      auth.config.keyPath ? 'the private key' : null,
      auth.secrets.password ? 'the saved password' : null,
      !auth.config.keyPath && !auth.secrets.password ? 'ssh-agent' : null,
    ].filter(Boolean);
    return new Error(
      `authentication failed for ${auth.config.user ?? 'the current user'}@${hostTarget(auth.config)} ` +
        `(tried ${methods.join(' and ') || 'no credentials — add a key or a password'})`,
    );
  }
  if (/timed out/i.test(message)) {
    return new Error(`connection to ${hostTarget(auth.config)} timed out after ${READY_TIMEOUT_MS} ms`);
  }
  return new Error(`${hostTarget(auth.config)}: ${message}`);
}

/** The options one mount connects with; every auth shape is decided here. */
export async function buildConnectOptions(
  auth: AuthSource,
  storedFingerprint: string | undefined,
  onFirstFingerprint: (fingerprint: string) => void,
): Promise<ConnectConfig> {
  const { config, secrets } = auth;
  const username = config.user ?? process.env.USER ?? '';
  if (!username) throw new Error('no SSH user configured and $USER is empty');

  const options: ConnectConfig = {
    host: config.host,
    port: config.port ?? 22,
    username,
    readyTimeout: READY_TIMEOUT_MS,
    keepaliveInterval: KEEPALIVE_INTERVAL_MS,
    keepaliveCountMax: KEEPALIVE_COUNT_MAX,
    hostVerifier: (key: Buffer) => {
      const fingerprint = fingerprintOf(key);
      if (storedFingerprint === undefined) {
        onFirstFingerprint(fingerprint);
        return true;
      }
      if (storedFingerprint !== fingerprint) {
        throw new Error(
          `host key for ${hostTarget(config)} changed: expected ${storedFingerprint}, got ${fingerprint}. ` +
            'If the server was re-keyed intentionally, delete the entry from ~/.kabmo/sshfs/hostKeys.json.',
        );
      }
      return true;
    },
  };

  if (config.keyPath !== undefined) {
    const file = Bun.file(config.keyPath);
    if (!(await file.exists())) throw new Error(`private key not found: ${config.keyPath}`);
    options.privateKey = await file.text();
    if (secrets.passphrase !== undefined) options.passphrase = secrets.passphrase;
  }
  if (secrets.password !== undefined) options.password = secrets.password;
  if (config.keyPath === undefined && secrets.password === undefined) {
    const agent = process.env.SSH_AUTH_SOCK;
    if (!agent) {
      throw new Error(
        'no credentials: set a password, set a private key, or run an ssh-agent with $SSH_AUTH_SOCK',
      );
    }
    options.agent = agent;
  }
  return options;
}

const HOME_TIMEOUT_MS = 5_000;

/**
 * Resolve a `~` root on the remote host.
 *
 * `$HOME` is a fact only the server knows: expanding it in the form would bake
 * one machine's home directory into a config another machine reads. The exec
 * runs once per connection, before the SFTP channel opens, so every later path
 * is built from the absolute directory the host itself reported.
 */
export async function resolveRemoteRoot(client: Client, root: string): Promise<string> {
  if (!root.startsWith('~')) return root;
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  const timer = setTimeout(() => reject(new Error('timed out reading $HOME on the remote host')), HOME_TIMEOUT_MS);
  const settle = (fn: () => void) => {
    clearTimeout(timer);
    fn();
  };
  client.exec('printf %s "$HOME"', (error, stream) => {
    if (error) {
      settle(() => reject(new Error(`could not resolve $HOME: ${error.message}`)));
      return;
    }
    let output = '';
    stream.on('data', (chunk: Buffer) => {
      output += chunk.toString('utf8');
    });
    stream.on('close', () => settle(() => resolve(output.trim())));
    stream.on('error', (streamError: Error) => settle(() => reject(streamError)));
  });
  const home = await promise;
  if (home === '') throw new Error('the remote host reported an empty $HOME');
  return root === '~' ? home : `${home}${root.slice(1)}`;
}

export interface OpenedClient {
  client: Client;
  /** Set only when this connection recorded a key for the first time. */
  firstFingerprint: string | null;
}

/** Connect and wait for `ready`; the caller owns closing the client. */
export async function openClient(
  auth: AuthSource,
  storedFingerprint: string | undefined,
): Promise<OpenedClient> {
  let firstFingerprint: string | null = null;
  const options = await buildConnectOptions(auth, storedFingerprint, (fingerprint) => {
    firstFingerprint = fingerprint;
  });
  const client = new Client();
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  client.once('ready', resolve);
  client.once('error', (error: Error) => reject(describeConnectError(error, auth)));
  try {
    client.connect(options);
    await promise;
  } catch (error) {
    client.end();
    throw error instanceof Error ? error : new Error(String(error));
  }
  // After the handshake an `error` is a transport failure, not a refused
  // connect: an EventEmitter with no listener would take the process down.
  client.on('error', () => undefined);
  return { client, firstFingerprint };
}

/** Auth + SFTP + root resolution, then close; returns the round-trip time. */
export async function probeMount(auth: AuthSource, storedFingerprint: string | undefined): Promise<number> {
  const started = Date.now();
  const { client } = await openClient(auth, storedFingerprint);
  try {
    const { promise: ready, resolve: openSftp, reject: failSftp } = Promise.withResolvers<SFTPWrapper>();
    client.sftp((error, handle) => (error ? failSftp(describeConnectError(error, auth)) : openSftp(handle)));
    const sftp = await ready;
    const root = await resolveRemoteRoot(client, auth.config.root ?? '/');
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    sftp.stat(root, (error) => (error ? reject(new Error(`${root}: ${error.message}`)) : resolve()));
    await promise;
    return Date.now() - started;
  } finally {
    client.end();
  }
}
