/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Test harness for the peer (multi-instance) realtime path.
 *
 * Two pieces, because both are awkward to build inside a test body:
 *
 *   - a RAW peer speaking the realtime wire protocol. The hub is process-wide
 *     (`globalThis`), so an in-process "owner" would share it with the relay
 *     under test and could exercise nothing; a raw socket is the only way to be
 *     genuinely other.
 *   - a lease holder in a SEPARATE process, parented by a wrapper that stays
 *     alive. The ownership guard treats a lease held by this very process —
 *     and a child this process spawned — as "our own", so a foreign holder has
 *     to be one generation further down.
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { RealtimeConnection } from '@/server/lib/realtime/hub.server';
import { sessionLeasePath } from '@/server/lib/omp/session/ownership.server';
import { leaseHeldByAnother } from '@kabmo-labs/kabmo-omp/session-runtime/lease-probe.server';
import { fileHolderPid } from '@kabmo-labs/kabmo-omp/session-runtime/lease-holder.server';
import { processParentPid } from '@kabmo-labs/kabmo-process/probe/identity';
import type { RealtimeServerFrame } from '@/shared/lib/realtime/protocol';

/** Spin the event loop until `condition` holds, up to `timeoutMs`. */
export async function waitUntil(condition: () => boolean, timeoutMs = 2_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (condition()) return;
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('condition never held');
}

/** A connection that hands each frame to whoever is waiting for it. */
export interface RecordingConnection extends RealtimeConnection {
  frames: RealtimeServerFrame[];
  awaitFrame: (match: (frame: RealtimeServerFrame) => boolean) => Promise<RealtimeServerFrame>;
}

export function recordingConnection(): RecordingConnection {
  const frames: RealtimeServerFrame[] = [];
  let waiter: { match: (frame: RealtimeServerFrame) => boolean; resolve: (frame: RealtimeServerFrame) => void } | null = null;
  return {
    topics: new Set(),
    snapshotted: new Set(),
    closed: false,
    frames,
    awaitFrame(match) {
      const hit = frames.find(match);
      if (hit) return Promise.resolve(hit);
      const { promise, resolve } = Promise.withResolvers<RealtimeServerFrame>();
      waiter = { match, resolve };
      return promise;
    },
    send: (frame) => {
      // Fan-out frames arrive already encoded; the harness reads frames.
      const decoded = typeof frame === 'string' ? (JSON.parse(frame) as RealtimeServerFrame) : frame;
      frames.push(decoded);
      const pending = waiter;
      if (pending?.match(decoded)) {
        waiter = null;
        pending.resolve(decoded);
      }
    },
  };
}

/** What the fake owner's socket saw and sent, for assertions. */
export interface FakePeer {
  port: number;
  /** The upgrade paths the relay dialed, in arrival order. */
  paths: string[];
  /** The topic lists the relay subscribed with, in arrival order. */
  subscriptions: string[][];
  /** Push a frame to every connected relay, as the owner's hub would. */
  send: (frame: RealtimeServerFrame) => void;
  stop: () => void;
}

/**
 * A raw peer: accepts upgrades and speaks the realtime surface the relay needs
 * (an inbound `subscribe`, outbound `snapshot`/`delta`).
 *
 * The dialed PATH is recorded, because that is where the relay's bug lived: a
 * relay aimed at the deleted `/api/agent/<id>/ws` reaches a route that does not
 * exist, so on a real server it never upgrades at all.
 */
export function startFakePeer(): FakePeer {
  const sockets = new Set<{ send: (data: string) => void }>();
  const paths: string[] = [];
  const subscriptions: string[][] = [];
  const server = Bun.serve({
    port: 0,
    fetch(request, srv) {
      paths.push(new URL(request.url).pathname);
      if (srv.upgrade(request)) return undefined;
      return new Response('expected a websocket upgrade', { status: 426 });
    },
    websocket: {
      open(ws) {
        sockets.add(ws);
      },
      message(_ws, raw) {
        const frame = JSON.parse(String(raw)) as { t?: string; topics?: string[] };
        if (frame.t === 'subscribe' && Array.isArray(frame.topics)) subscriptions.push(frame.topics);
      },
      close(ws) {
        sockets.delete(ws);
      },
    },
  });
  // `port` is optional on the type (a unix-socket listener has none) but always
  // present for a TCP bind; narrow on it rather than asserting a shape.
  if (typeof server.port !== 'number') throw new Error('fake peer has no port');
  return {
    port: server.port,
    paths,
    subscriptions,
    send: (frame) => {
      for (const socket of sockets) socket.send(JSON.stringify(frame));
    },
    stop: () => server.stop(true),
  };
}

/**
 * The two directories the ownership guard reads, redirected into temp roots.
 *
 * Both MUST be redirected: without them the guard inspects the developer's real
 * `~/.omp` and `~/.kabmo`, where a live session of the same id — or a real
 * running instance — would decide the answer instead of the test's fixture.
 */
export interface PeerRoots {
  stateRoot: string;
  dataRoot: string;
  restore: () => void;
}

export function usePeerRoots(): PeerRoots {
  const stateRoot = join(tmpdir(), `kabmo-peer-state-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const dataRoot = join(tmpdir(), `kabmo-peer-data-${Date.now()}-${Math.random().toString(16).slice(2)}`);
  // `sessionOwnersDir` takes the XDG branch only once the app root exists.
  mkdirSync(join(stateRoot, 'omp', 'run', 'session-owners'), { recursive: true });
  mkdirSync(dataRoot, { recursive: true });

  const saved = {
    state: Bun.env.XDG_STATE_HOME,
    data: Bun.env.KABMO_DATA_DIR,
    agent: Bun.env.PI_CODING_AGENT_DIR,
    db: Bun.env.KABMO_DB_PATH,
  };
  Bun.env.XDG_STATE_HOME = stateRoot;
  Bun.env.KABMO_DATA_DIR = dataRoot;
  Bun.env.PI_CODING_AGENT_DIR = join(stateRoot, 'agent');
  Bun.env.KABMO_DB_PATH = join(dataRoot, 'db.sqlite');
  delete globalThis.__kabmoDb;

  return {
    stateRoot,
    dataRoot,
    restore: () => {
      if (saved.state === undefined) delete Bun.env.XDG_STATE_HOME;
      else Bun.env.XDG_STATE_HOME = saved.state;
      if (saved.data === undefined) delete Bun.env.KABMO_DATA_DIR;
      else Bun.env.KABMO_DATA_DIR = saved.data;
      if (saved.agent === undefined) delete Bun.env.PI_CODING_AGENT_DIR;
      else Bun.env.PI_CODING_AGENT_DIR = saved.agent;
      if (saved.db === undefined) delete Bun.env.KABMO_DB_PATH;
      else Bun.env.KABMO_DB_PATH = saved.db;
    },
  };
}

/** A lease holder in another process: the bun pid, and the pid it is parented by. */
export interface ForeignLease {
  pid: number;
  /** The holder's PARENT now, which is the pid an instance record must name. */
  parentPid: number;
}

/**
 * Hold `sessionId`'s lease from a SEPARATE process — the shape a real second
 * Kabmo instance's omp child has.
 *
 * A lease held by this very process is deliberately NOT a conflict (the local
 * registry already answers for it), and a directly-spawned child is "our own
 * child" by the guard's parent rule — so the holder is spawned as the wrapper
 * shell's child, one generation down.
 *
 * The wrapper STAYS ALIVE (`wait`) for as long as the holder runs, so
 * `parentPid` is a stable, live pid the instance record can name. The previous
 * wrapper exited at once and left `bun` under the kernel's reaper — on the Linux
 * gate that was pid 1, and a record naming init did not match (`ownerCalls` was
 * `[]`, measured on `43568904108` and again on `47286715621`).
 */
export async function holdLeaseInForeignProcess(sessionId: string): Promise<ForeignLease> {
  const lease = sessionLeasePath(sessionId);
  writeFileSync(lease, '');
  const script = `
    const { holdSessionLease } = await import('@kabmo-labs/kabmo-omp/session-runtime/lease-probe.server');
    holdSessionLease(process.argv[1]);
    await Promise.withResolvers().promise;
  `;
  const inner = `exec ${JSON.stringify(process.execPath)} -e '${script.replace(/'/g, `'\\''`)}' '${lease}'`;
  // The wrapper STAYS ALIVE as the holder's parent, and it does so without
  // `wait`: a shell's job table is not something this harness should bet the
  // guard's parent lookup on (the Linux gate had the wrapper gone by resolve
  // time, leaving the holder under init). `exec sleep` keeps the SAME pid —
  // now sleeping — for the rest of the test; the callers kill it with the
  // holder.
  //
  // The child pid arrives through a FILE, not stdout: a live wrapper never
  // closes its stdout pipe, so reading it to EOF would hang until the holder
  // died.
  const pidFile = join(tmpdir(), `kabmo-holder-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.pid`);
  const child = Bun.spawn(['sh', '-c', `${inner} >/dev/null 2>&1 & echo $! > '${pidFile}' ; exec sleep 3600`], {
    stdout: 'ignore',
    stderr: 'ignore',
    env: { ...Bun.env },
  });
  let pid = 0;
  await waitUntil(() => {
    try {
      pid = Number(readFileSync(pidFile, 'utf8').trim());
    } catch {
      return false;
    }
    return Number.isInteger(pid) && pid > 0;
  });
  rmSync(pidFile, { force: true });
  await waitUntil(() => leaseHeldByAnother(lease) === true);
  // The guard matches the holder's PARENT against an instance record, so the
  // parent must really be this wrapper — a reparented holder would leave the
  // record naming a pid nobody is running.
  if (processParentPid(pid) !== child.pid) {
    throw new Error(`the lease holder left its wrapper (parent ${processParentPid(pid)}, expected ${child.pid})`);
  }
  // The guard's OWN two steps, both settled before the caller resolves: the
  // lease is held (above) and the holder is NAMEABLE. Naming it walks the
  // process table — `/proc` on the Linux gate — and that read can lag the lock
  // itself. A resolve made inside that window saw no holder, fell back to the
  // local `{running:false}`, and the relay test reported an empty owner call
  // while the same lookup succeeded a moment later (measured on the gate).
  await waitUntil(() => fileHolderPid(lease) === pid);
  return { pid, parentPid: child.pid };
}
