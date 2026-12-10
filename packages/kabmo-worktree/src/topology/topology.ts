/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Worktree topology of one repository, and the session → worktree lookup built
 * on it.
 *
 * A session's badge is derived from its own cwd, never from a stored
 * association: the cwd is the truth and it survives a branch rename.
 *
 * The topology is cached per primary root for a short TTL, because the sidebar
 * scan runs on every publish while `git worktree list` costs a spawn per
 * repository. `invalidateWorktreeTopology()` is called by the create and remove
 * paths, and by the `workspace-dirty` signal, so a worktree made a second ago
 * appears without waiting the TTL out.
 */

import { canonicalPath } from '@kabmo-labs/kabmo-fs/canonical';
import { sep } from 'node:path';
import { listWorktrees, NotARepositoryError, type WorktreeEntry } from './list';
import type { SessionWorktreeInfo } from '@kabmo-labs/kabmo-worktree/types';

const TOPOLOGY_TTL_MS = 10_000;

declare global {
  // eslint-disable-next-line no-var
  var __kabmoWorktreeTopology:
    | Map<string, { entries: WorktreeEntry[]; expiresAt: number; inFlight?: Promise<WorktreeEntry[]> }>
    | undefined;
}

function topologyCache(): Map<string, { entries: WorktreeEntry[]; expiresAt: number; inFlight?: Promise<WorktreeEntry[]> }> {
  globalThis.__kabmoWorktreeTopology ??= new Map();
  return globalThis.__kabmoWorktreeTopology;
}

/** Drop the cache for one repository, or all of them. */
export async function invalidateWorktreeTopology(primaryRoot?: string): Promise<void> {
  const cache = topologyCache();
  if (!primaryRoot) {
    cache.clear();
    return;
  }
  cache.delete(await canonicalPath(primaryRoot));
}

/**
 * Every worktree of `primaryRoot`, cached for a few seconds.
 *
 * A DEFINITIVE "not a repository" answer is cached for the same TTL: a plain
 * workspace folder does not become a repository between two sidebar builds, and
 * re-spawning `git worktree list` for every non-repository folder on every
 * build was pure cost. A transient failure (git missing, EACCES, a killed
 * child) is still not cached — the next read must retry it.
 */
export async function readProjectWorktrees(primaryRoot: string): Promise<WorktreeEntry[]> {
  const cache = topologyCache();
  // Keyed by the CANONICAL root: a caller holding `/tmp/x` and one holding
  // `/private/tmp/x` are asking about one repository, and two entries would let
  // an invalidation miss the entry a later read created (measured: the
  // invalidation dropped nothing and the new worktree stayed invisible).
  const key = await canonicalPath(primaryRoot);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.entries;
  if (hit?.inFlight) return hit.inFlight;

  const inFlight = listWorktrees(key)
    .then((entries) => {
      cache.set(key, { entries, expiresAt: Date.now() + TOPOLOGY_TTL_MS });
      return entries;
    })
    .catch((error: unknown) => {
      if (error instanceof NotARepositoryError) {
        cache.set(key, { entries: [], expiresAt: Date.now() + TOPOLOGY_TTL_MS });
      } else {
        cache.delete(key);
      }
      throw error;
    });

  cache.set(key, { entries: hit?.entries ?? [], expiresAt: 0, inFlight });
  return inFlight;
}

/**
 * The worktree holding `cwd`, or null when the session runs in the checkout
 * itself — a chat in the main repository is not a "worktree session", and a
 * badge on every row would be noise — or in none.
 *
 * Longest path wins, so a worktree nested inside another resolves to the inner
 * checkout: the directory the agent actually writes to.
 *
 * `entries` must be the canonical, `isPrimary`-stamped rows
 * `readProjectWorktrees` returns; this function still canonicalizes `cwd`, but
 * deliberately not every entry (that was one realpath per entry per session).
 */
export async function worktreeForCwd(
  entries: WorktreeEntry[],
  cwd: string,
  primaryRoot: string,
): Promise<SessionWorktreeInfo | null> {
  return worktreeForCanonicalCwd(entries, await canonicalPath(cwd), primaryRoot);
}

/**
 * The pure half of `worktreeForCwd`, for a caller resolving many sessions: the
 * cwd is canonicalized once per unique directory, then compared as a prefix
 * against entries that are already canonical.
 */
export function worktreeForCanonicalCwd(
  entries: WorktreeEntry[],
  canonicalCwd: string,
  primaryRoot: string,
): SessionWorktreeInfo | null {
  let best: WorktreeEntry | null = null;
  let bestLength = -1;

  for (const entry of entries) {
    if (!entry.path || entry.isPrimary) continue;
    if (!(canonicalCwd === entry.path || canonicalCwd.startsWith(`${entry.path}${sep}`))) continue;
    const length = entry.path.length;
    if (length <= bestLength) continue;
    best = entry;
    bestLength = length;
  }

  if (!best) return null;
  return {
    branch: best.branch,
    path: best.path,
    primaryRoot,
    status: best.missing ? 'missing' : 'ready',
    detached: best.detached,
  };
}

/**
 * One lookup per session of one repository, sharing a single topology read.
 * Sessions whose cwd is outside every worktree are absent from the map — the
 * caller treats "absent" as "an ordinary session", which is the common case.
 */
export async function sessionWorktreeMap(
  primaryRoot: string,
  sessions: readonly { id: string; cwd: string }[],
): Promise<Map<string, SessionWorktreeInfo>> {
  const result = new Map<string, SessionWorktreeInfo>();
  if (sessions.length === 0) return result;

  let entries: WorktreeEntry[];
  try {
    entries = await readProjectWorktrees(primaryRoot);
  } catch {
    // A repository git cannot read has no badges to draw; it must not fail the
    // sidebar, which lists sessions from files rather than from git.
    return result;
  }
  if (entries.length <= 1) return result;

  // Session cwds repeat heavily (every chat in a worktree names the same
  // directory), so canonicalize each UNIQUE cwd once instead of once per
  // session per entry.
  const canonicalByCwd = new Map<string, Promise<string>>();
  const canonicalFor = (cwd: string): Promise<string> => {
    let pending = canonicalByCwd.get(cwd);
    if (!pending) {
      pending = canonicalPath(cwd);
      canonicalByCwd.set(cwd, pending);
    }
    return pending;
  };
  const resolved = await Promise.all(
    sessions.map(async (session) => ({
      id: session.id,
      info: worktreeForCanonicalCwd(entries, await canonicalFor(session.cwd), primaryRoot),
    })),
  );
  for (const { id, info } of resolved) {
    if (info) result.set(id, info);
  }
  return result;
}