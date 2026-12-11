/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Cross-process session ownership: who else is writing this session file, and
 * which Kabmo instances owns that writer.
 *
 * ## Why this exists
 *
 * omp 18.5.0 introduced a per-session ownership lease
 * (`~/.omp/run/session-owners/<id>.lock`, an OS lock held for the life of the
 * omp process that opened the session; `flock` on macOS, an
 * open-file-description lock on Linux since 19.0.1). A second omp that resumes a
 * file whose lease is already held is NOT allowed to mix its entries in: it
 * moves itself to a sibling file with a new session id and `parentSession`
 * pointing at the old one (`reason: "open-elsewhere"`).
 *
 * The Kabmo's own registry (`globalThis.__ompSessions`) is PER PROCESS, so
 * `startRpcSession` cannot see a session a second Kabmo instances is already
 * running. Resuming that file is exactly the case omp forks — the user sees a
 * duplicate sidebar row with the same title (both files share the opening
 * message), and their conversation is split across two files.
 *
 * Verified by reproduction: one Kabmo instance running a session, a second
 * instance sending a prompt to the same id, and omp logging
 * `Session moved to a new file … open-elsewhere` within a second.
 *
 * ## Two questions, both answered without a subprocess
 *
 *   - "Is the lease held?" — the platform's own lock primitive
 *     (`lease-probe.server.ts`): `flock` on macOS, an open-file-description
 *     lock on Linux since omp 19.0.1.
 *   - "Who holds it?" — the pid with an open descriptor on the lease file,
 *     found by walking the process table (`lease-holder.server.ts`, FFI on
 *     macOS, `/proc` on Linux). This is what `lsof -t` answers, asked directly.
 *
 * The holder's PARENT is then matched against Kabmo's instance records:
 * an omp child is spawned by a server, so its parent IS the instance a client
 * must be relayed to. That also tells a foreign writer from this process's own
 * child (a stale registry entry is parented by us).
 *
 * ## omp 19.5.0: the lease is Kabmo's now
 *
 * 19.5.0 moved session ownership into its single per-user daemon and REMOVED
 * the per-session lock directory: with no daemon running (Kabmo never starts
 * one) `claimSession` protects only inside one realm, and
 * `probeSessionLeases` answers "free". The old `<id>.lock` therefore stops
 * appearing, which would silently turn this guard off and let two instances
 * split one conversation.
 *
 * Kabmo therefore takes its own lease, `<id>.kabmo.lock`, in the same
 * directory and holds it for as long as it serves the session. The probe
 * checks omp's legacy path first (an older omp child still owns it), then
 * Kabmo's. A Kabmo lease's holder is the SERVER itself, so its pid maps to an
 * instance record directly rather than through a parent. The kernel releases
 * either lock when the holder dies, so a crash needs no cleanup.
 */

import fs from 'fs';
import path from 'path';
import { isProcessAlive } from '@kabmo-labs/kabmo-process/probe/identity';
import { getConfigRoot } from '@kabmo-labs/kabmo-omp/paths';
import { listInstanceRecords, type InstanceRecord } from '@/server/lib/lifecycle/instance';
import { holdSessionLease, leaseHeldByAnother } from '@kabmo-labs/kabmo-omp/session-runtime/lease-probe.server';
import { fileHolderPid } from '@kabmo-labs/kabmo-omp/session-runtime/lease-holder.server';
import { processParentPid } from '@kabmo-labs/kabmo-process/probe/identity';

/** Who is holding a session's omp ownership lease. */
export interface SessionOwnership {
  /** OS pid of the omp process holding the lease, when Kabmo can name it. */
  holderPid: number | null;
  /**
   * The Kabmo instance serving that holder, when it can be resolved. Null
   * when the holder cannot be placed (an `omp` CLI run has no instance record)
   * — the caller then reports the refusal on its own.
   */
  owner: InstanceRecord | null;
  /** How the holder was found. */
  source: 'lease';
}

/**
 * Thrown when a spawn would write a session another process already owns.
 *
 * Carries the resolved owner so the route can relay the request to the instance
 * that should serve it, instead of only a refusal the client cannot act on.
 */
export class SessionOwnedElsewhereError extends Error {
  readonly sessionId: string;
  readonly ownership: SessionOwnership;

  constructor(sessionId: string, ownership: SessionOwnership) {
    const where = ownership.owner ? ` (Kabmo on port ${ownership.owner.port})` : '';
    super(`This session is being run by another process${where}. Open it there instead of starting a second writer.`);
    this.name = 'SessionOwnedElsewhereError';
    this.sessionId = sessionId;
    this.ownership = ownership;
  }
}

/**
 * Directory holding omp's session ownership leases.
 *
 * Mirrors `getSessionOwnersDir` in `@oh-my-pi/pi-utils/dirs`: the XDG state
 * layout is honored only once its app root already exists, otherwise the
 * leases live under the config root (`~/.omp`, or `PI_CONFIG_DIR`).
 */
export function sessionOwnersDir(): string {
  const xdg = Bun.env.XDG_STATE_HOME;
  if (xdg) {
    const candidate = path.join(xdg, 'omp', 'run', 'session-owners');
    try {
      if (fs.statSync(candidate).isDirectory()) return candidate;
    } catch {
      // Not an XDG install: fall through to the config root.
    }
  }
  return path.join(getConfigRoot(), 'run', 'session-owners');
}

/**
 * Lease filename for a session id.
 *
 * omp keys the lease by the session id from the journal header, and hashes any
 * id that is not a plain token so it cannot name a path outside the directory.
 * Ported verbatim from `tryAcquireSessionLease`, INCLUDING the `.lock` suffix
 * `tryAcquireFileLock` appends: the real file is `<name>.lock`, and a path
 * without the suffix would never exist, so the guard would never fire.
 */
export function sessionLeasePath(sessionId: string): string {
  return path.join(sessionOwnersDir(), `${leaseName(sessionId)}.lock`);
}

/**
 * Kabmo's own lease for the same session. A DISTINCT suffix on purpose: an omp
 * child on 18.5–19.4 would read `<id>.lock` as "owned elsewhere" and fork the
 * conversation, so Kabmo never writes that name for its own claim.
 */
export function kabmoSessionLeasePath(sessionId: string): string {
  return path.join(sessionOwnersDir(), `${leaseName(sessionId)}.kabmo.lock`);
}

/** omp's own token/hash naming, shared by both files. */
function leaseName(sessionId: string): string {
  return /^[A-Za-z0-9_-]{1,128}$/.test(sessionId)
    ? sessionId
    : `h-${Bun.hash.wyhash(sessionId).toString(16).padStart(16, '0')}`;
}

declare global {
  // eslint-disable-next-line no-var
  var __ompSessionLeases: Map<string, () => void> | undefined;
}

function heldLeases(): Map<string, () => void> {
  return (globalThis.__ompSessionLeases ??= new Map());
}

/**
 * Claim `sessionId` for this process. Idempotent: the registry refuses a second
 * live session under one id, and a hot reload keeps the map on `globalThis`.
 * A host without the lock primitive (Windows) cannot hold one; its probe
 * already answers `null`, so the guard degrades exactly as it did before.
 */
export function acquireSessionLease(sessionId: string): void {
  const leases = heldLeases();
  if (leases.has(sessionId)) return;
  const leasePath = kabmoSessionLeasePath(sessionId);
  try {
    fs.mkdirSync(path.dirname(leasePath), { recursive: true });
    if (!fs.existsSync(leasePath)) fs.closeSync(fs.openSync(leasePath, 'a'));
    leases.set(sessionId, holdSessionLease(leasePath).release);
  } catch {
    // Unlockable host or unwritable run directory: the probe reports the same
    // gap, and refusing to spawn would be worse than the race it prevents.
  }
}

/** Drop the claim; a wrapper's destroy calls this once. */
export function releaseSessionLease(sessionId: string): void {
  const leases = heldLeases();
  const release = leases.get(sessionId);
  if (!release) return;
  leases.delete(sessionId);
  release();
}

/**
 * Re-key the claim when omp answers a DIFFERENT id than the file's (a forked
 * resume). The requested alias is released with the wrapper either way.
 */
export function moveSessionLease(from: string, to: string): void {
  if (from === to) return;
  releaseSessionLease(from);
  acquireSessionLease(to);
}

/**
 * Who holds `sessionId`, or null when it is free — including when the only
 * holder is THIS process (not a conflict; the local registry already answers).
 *
 * `selfPid` is Kabmo server's own pid: a holder parented by this process
 * is our own child, never a foreign writer.
 */
export async function resolveSessionOwnership(
  sessionId: string,
  selfPid: number = process.pid,
): Promise<SessionOwnership | null> {
  const legacy = sessionLeasePath(sessionId);
  if (leaseHeldByAnother(legacy) === true) return legacyHolder(legacy, selfPid);

  // omp 19.5.0 writes no lease unless its daemon runs (Kabmo never starts one),
  // so Kabmo's own claim is the only cross-process fact when both sides are
  // current.
  const own = kabmoSessionLeasePath(sessionId);
  if (leaseHeldByAnother(own) !== true) return null;
  const holderPid = fileHolderPid(own);
  if (holderPid === null) return { holderPid: null, owner: null, source: 'lease' };
  if (holderPid === selfPid) return null;
  const records = listInstanceRecords().filter((record) => isProcessAlive(record.pid));
  const owner =
    records.find((record) => record.pid === holderPid) ??
    records.find((record) => record.pid === processParentPid(holderPid)) ??
    null;
  return { holderPid, owner, source: 'lease' };
}

/** Who holds omp's legacy per-session lease (18.5–19.4). */
function legacyHolder(leasePath: string, selfPid: number): SessionOwnership | null {
  const holderPid = fileHolderPid(leasePath);
  if (holderPid === null) {
    // Held, but the holder cannot be named (a platform without the fd walk).
    // A real conflict with no instance to relay to.
    return { holderPid: null, owner: null, source: 'lease' };
  }
  if (holderPid === selfPid) return null;

  const parentPid = processParentPid(holderPid);
  // A holder parented by THIS process is our own child — a stale registry
  // entry, not a second instance.
  if (parentPid === selfPid) return null;
  const owner = parentPid === null
    ? null
    : listInstanceRecords().find((record) => record.pid === parentPid && isProcessAlive(record.pid)) ?? null;
  return { holderPid, owner, source: 'lease' };
}

/** True when this session is running somewhere other than this process. */
export async function isSessionOwnedElsewhere(sessionId: string, selfPid: number = process.pid): Promise<boolean> {
  return (await resolveSessionOwnership(sessionId, selfPid)) !== null;
}
