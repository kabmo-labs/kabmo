/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Live SSH shells, their scrollback, and their subscribers.
 *
 * The terminal is the one place where output is a STREAM, not a snapshot: the
 * plugin's realtime topic carries one value per publish, so a terminal pushed
 * through it would lose every chunk that arrived between two frames. This
 * registry keeps an ordered per-session buffer that an SSE reader replays and
 * then follows live.
 *
 * The stream is a structural interface, so the registry's trimming and fan-out
 * rules are tested without an SSH channel.
 */

import { randomUUID } from 'node:crypto';

/** How much scrollback a fresh attachment replays. */
export const BACKLOG_BYTES = 256 * 1024;

export interface ShellStream {
  write(data: string): boolean;
  setWindow(rows: number, cols: number): void;
  close(): void;
  onData(listener: (chunk: Uint8Array) => void): void;
  onClose(listener: () => void): void;
}

export interface ShellSession {
  id: string;
  mount: string;
  stream: ShellStream;
  closed: boolean;
}

type Subscriber = (chunk: Uint8Array) => void;
type CloseSubscriber = () => void;

export class ShellRegistry {
  private readonly sessions = new Map<string, ShellSession>();
  private readonly backlog = new Map<string, Uint8Array[]>();
  private readonly backlogBytes = new Map<string, number>();
  private readonly subscribers = new Map<string, Set<Subscriber>>();
  private readonly closeSubscribers = new Map<string, Set<CloseSubscriber>>();
  private readonly releases = new Map<string, () => void>();

  /** Register an opened channel; `release` runs once when it ends. */
  open(mount: string, stream: ShellStream, release: () => void): string {
    const id = randomUUID();
    const session: ShellSession = { id, mount, stream, closed: false };
    this.sessions.set(id, session);
    this.backlog.set(id, []);
    this.backlogBytes.set(id, 0);
    this.releases.set(id, release);
    stream.onData((chunk) => this.push(id, chunk));
    stream.onClose(() => this.finish(id));
    return id;
  }

  private push(id: string, chunk: Uint8Array): void {
    const list = this.backlog.get(id);
    if (!list) return;
    if (chunk.byteLength > BACKLOG_BYTES) {
      const tail = chunk.subarray(chunk.byteLength - BACKLOG_BYTES);
      list.length = 0;
      list.push(tail);
      this.backlogBytes.set(id, tail.byteLength);
    } else {
      list.push(chunk);
      let total = (this.backlogBytes.get(id) ?? 0) + chunk.byteLength;
      while (total > BACKLOG_BYTES && list.length > 1) {
        total -= list[0]?.byteLength ?? 0;
        list.shift();
      }
      this.backlogBytes.set(id, total);
    }
    for (const subscriber of this.subscribers.get(id) ?? []) subscriber(chunk);
  }

  private finish(id: string): void {
    const session = this.sessions.get(id);
    if (!session || session.closed) return;
    session.closed = true;
    for (const listener of this.closeSubscribers.get(id) ?? []) listener();
    this.subscribers.delete(id);
    this.closeSubscribers.delete(id);
    this.releases.get(id)?.();
    this.releases.delete(id);
  }

  get(id: string): ShellSession | undefined {
    return this.sessions.get(id);
  }

  /** Replay the scrollback, then follow live; returns the unsubscribe. */
  subscribe(id: string, onChunk: Subscriber, onClose: CloseSubscriber): () => void {
    const session = this.sessions.get(id);
    if (!session) {
      onClose();
      return () => undefined;
    }
    for (const chunk of this.backlog.get(id) ?? []) onChunk(chunk);
    const set = this.subscribers.get(id) ?? new Set<Subscriber>();
    set.add(onChunk);
    this.subscribers.set(id, set);
    const closes = this.closeSubscribers.get(id) ?? new Set<CloseSubscriber>();
    closes.add(onClose);
    this.closeSubscribers.set(id, closes);
    if (session.closed) onClose();
    return () => {
      set.delete(onChunk);
      closes.delete(onClose);
    };
  }

  write(id: string, data: string): boolean {
    const session = this.sessions.get(id);
    if (!session || session.closed) return false;
    session.stream.write(data);
    return true;
  }

  resize(id: string, cols: number, rows: number): boolean {
    const session = this.sessions.get(id);
    if (!session || session.closed) return false;
    session.stream.setWindow(rows, cols);
    return true;
  }

  close(id: string): boolean {
    const session = this.sessions.get(id);
    if (!session) return false;
    session.stream.close();
    this.finish(id);
    return true;
  }

  closeAll(): void {
    for (const id of [...this.sessions.keys()]) this.close(id);
  }
}
