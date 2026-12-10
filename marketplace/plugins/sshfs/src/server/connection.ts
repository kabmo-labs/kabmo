/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One SSH connection per mount, leased for the length of an operation.
 *
 * Two rules make the mount usable rather than merely connected:
 *
 * - **A lease is what the idle timer counts.** An operation (a listing, a
 *   download, a shell) holds the connection open; when the last lease ends the
 *   timer starts. Without leases a 60-second idle close would cut a download
 *   that took 61 seconds, which reads as a broken network rather than a policy.
 * - **A dead transport is not reused.** `ssh2` emits `close` on the client
 *   when the socket breaks; the mount is dropped, the browser is told, and the
 *   next operation reconnects. Reusing the socket would answer every call with
 *   "channel closed" forever.
 */

import type { Client, ClientChannel, SFTPWrapper } from 'ssh2';
import { hostTarget, openClient, resolveRemoteRoot } from './ssh';
import type { ConfigStore } from './store';
import type { SftpSession } from './sftp';
import { IDLE_CLOSE_MS, type SshFsConfig } from '../protocol';
import type { ShellRegistry, ShellStream } from './shell';

export interface StateEvent {
  name: string;
  connected: boolean;
  reason?: 'lost';
}

export interface MountInfo {
  name: string;
  root: string;
  user: string;
  host: string;
  port: number;
}

interface LiveMount {
  name: string;
  config: SshFsConfig;
  info: MountInfo;
  client: Client;
  sftp: SftpSession;
  leases: number;
  idle: ReturnType<typeof setTimeout> | null;
  closing: boolean;
}

function wrapChannel(channel: ClientChannel): ShellStream {
  return {
    write: (data) => channel.write(data),
    setWindow: (rows, cols) => channel.setWindow(rows, cols, 0, 0),
    close: () => channel.end(),
    onData: (listener) => {
      channel.on('data', (chunk: Buffer) => listener(chunk));
    },
    onClose: (listener) => {
      channel.on('close', listener);
    },
  };
}

export class MountManager {
  private readonly live = new Map<string, LiveMount>();
  private readonly pending = new Map<string, Promise<LiveMount>>();

  constructor(
    private readonly store: ConfigStore,
    private readonly onState: (event: StateEvent) => void,
  ) {}

  isConnected(name: string): boolean {
    return this.live.has(name);
  }

  info(name: string): MountInfo | undefined {
    return this.live.get(name)?.info;
  }

  /** Connect (or reuse), reporting the mount's facts. */
  async connect(name: string): Promise<MountInfo> {
    const mount = await this.ensure(name);
    return mount.info;
  }

  private async ensure(name: string): Promise<LiveMount> {
    const existing = this.live.get(name);
    if (existing) return existing;
    const pending = this.pending.get(name);
    if (pending) return pending;
    const promise = this.open(name).finally(() => this.pending.delete(name));
    this.pending.set(name, promise);
    return promise;
  }

  private async open(name: string): Promise<LiveMount> {
    const snapshot = await this.store.load();
    const config = snapshot.configs.find((candidate) => candidate.name === name);
    if (!config) throw new Error(`no mount named "${name}"`);
    const auth = { config, secrets: snapshot.secrets[name] ?? {} };
    const opened = await openClient(auth, snapshot.hostKeys[hostTarget(config)]);
    const target = hostTarget(config);
    if (opened.firstFingerprint !== null) {
      await this.store.rememberHostKey(target, opened.firstFingerprint);
    }
    let root: string;
    try {
      root = await resolveRemoteRoot(opened.client, config.root ?? '/');
    } catch (error) {
      opened.client.end();
      throw error;
    }
    const sftp = await this.openSftp(opened.client, target);
    const port = config.port ?? 22;
    const mount: LiveMount = {
      name,
      config,
      info: {
        name,
        root,
        user: config.user ?? process.env.USER ?? '',
        host: config.host,
        port,
      },
      client: opened.client,
      sftp,
      leases: 0,
      idle: null,
      closing: false,
    };
    this.live.set(name, mount);
    opened.client.on('close', () => this.drop(mount, true));
    opened.client.on('end', () => this.drop(mount, true));
    this.onState({ name, connected: true });
    return mount;
  }

  private async openSftp(client: Client, target: string): Promise<SftpSession> {
    const { promise, resolve, reject } = Promise.withResolvers<SFTPWrapper>();
    client.sftp((error, handle) => (error ? reject(new Error(`${target}: ${error.message}`)) : resolve(handle)));
    return (await promise) as unknown as SftpSession;
  }

  private drop(mount: LiveMount, lost: boolean): void {
    if (this.live.get(mount.name) !== mount) return;
    this.live.delete(mount.name);
    this.clearIdle(mount);
    if (!mount.closing) this.onState({ name: mount.name, connected: false, ...(lost ? { reason: 'lost' as const } : {}) });
  }

  async disconnect(name: string): Promise<boolean> {
    const mount = this.live.get(name);
    if (!mount) return false;
    mount.closing = true;
    this.live.delete(name);
    this.clearIdle(mount);
    mount.client.end();
    this.onState({ name, connected: false });
    return true;
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.live.keys()].map((name) => this.disconnect(name)));
  }

  private clearIdle(mount: LiveMount): void {
    if (mount.idle !== null) clearTimeout(mount.idle);
    mount.idle = null;
  }

  private armIdle(mount: LiveMount): void {
    if (mount.closing || mount.leases > 0 || mount.idle !== null) return;
    mount.idle = setTimeout(() => {
      mount.idle = null;
      if (mount.leases === 0) void this.disconnect(mount.name);
    }, IDLE_CLOSE_MS);
  }

  /** Run one operation against a leased connection. */
  async withSftp<T>(name: string, operation: (sftp: SftpSession, root: string) => Promise<T>): Promise<T> {
    const lease = await this.hold(name);
    try {
      return await operation(lease.session, lease.root);
    } finally {
      lease.release();
    }
  }

  /**
   * A lease the caller releases itself.
   *
   * A streaming response outlives the function that opened it: the body is
   * still being read when `withSftp` would have returned, and releasing then
   * lets the idle timer close the socket in the middle of a download. The
   * holder releases when its stream ends or is cancelled.
   */
  async hold(name: string): Promise<{ session: SftpSession; root: string; release: () => void }> {
    const mount = await this.ensure(name);
    mount.leases += 1;
    this.clearIdle(mount);
    let released = false;
    return {
      session: mount.sftp,
      root: mount.info.root,
      release: () => {
        if (released) return;
        released = true;
        mount.leases -= 1;
        this.armIdle(mount);
      },
    };
  }

  /** Open an interactive shell; the registry releases the lease on close. */
  async openShell(
    name: string,
    cols: number,
    rows: number,
    registry: ShellRegistry,
  ): Promise<{ sessionId: string; root: string }> {
    const mount = await this.ensure(name);
    mount.leases += 1;
    this.clearIdle(mount);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      mount.leases -= 1;
      this.armIdle(mount);
    };
    try {
      const { promise, resolve, reject } = Promise.withResolvers<ClientChannel>();
      mount.client.shell({ term: 'xterm-256color', cols, rows }, (error, channel) => {
        if (error) reject(new Error(`${mount.info.host}: ${error.message}`));
        else resolve(channel);
      });
      const channel = await promise;
      const sessionId = registry.open(name, wrapChannel(channel), release);
      return { sessionId, root: mount.info.root };
    } catch (error) {
      release();
      throw error;
    }
  }
}
