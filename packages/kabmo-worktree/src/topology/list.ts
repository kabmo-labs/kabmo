/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `git worktree list --porcelain`, parsed into rows.
 *
 * The two markers a naive parse loses, and both matter to a reader:
 *
 *  - **no `branch` line** → detached HEAD, which the row shows as `detached @
 *    <sha>` and the delete dialog treats as not-a-branch;
 *  - **`prunable`** → the directory is gone or the gitdir pointer is broken. The
 *    entry STAYS in the list: the sessions that lived there must keep their row,
 *    and dropping it would hide them with no way back.
 *
 * Paths are canonicalized here, once, for every consumer — git echoes the
 * spelling it was given while the repository root resolves through symlinks, and
 * two spellings of one directory must not read as two worktrees.
 */

import { existsSync } from 'fs';
import { canonicalPath } from '@kabmo-labs/kabmo-fs/canonical';
import { runGit } from '@kabmo-labs/kabmo-git/runner/git-run';
import { resolveProjectRoot } from '@kabmo-labs/kabmo-omp/worktree';

export interface WorktreeEntry {
  path: string;
  /** `refs/heads/` stripped; `''` when detached. */
  branch: string;
  head: string;
  detached: boolean;
  /** git reports it prunable, or the directory is not there. */
  missing: boolean;
  /** The checkout the worktree was created from — never removable. */
  isPrimary: boolean;
}

/** Split on blank lines; a bare repository is not a checkout anything can run in. */
export function parseWorktreePorcelain(stdout: string): Omit<WorktreeEntry, 'isPrimary'>[] {
  interface Pending {
    path: string;
    branch?: string;
    head?: string;
    missing: boolean;
    bare: boolean;
  }

  const entries: Omit<WorktreeEntry, 'isPrimary'>[] = [];
  let current: Pending | null = null;

  const flush = () => {
    if (!current?.path || current.bare) {
      current = null;
      return;
    }
    const branch = current.branch ?? '';
    const head = current.head ?? '';
    entries.push({
      path: current.path,
      branch,
      head,
      detached: !branch && Boolean(head),
      missing: current.missing,
    });
    current = null;
  };

  for (const rawLine of stdout.split('\n')) {
    const line = rawLine.trimEnd();
    if (!line) {
      flush();
      continue;
    }
    if (line.startsWith('worktree ')) {
      flush();
      current = { path: line.slice('worktree '.length).trim(), missing: false, bare: false };
      continue;
    }
    if (!current) continue;
    if (line.startsWith('HEAD ')) {
      current.head = line.slice('HEAD '.length).trim();
      continue;
    }
    if (line.startsWith('branch ')) {
      current.branch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
      continue;
    }
    if (line === 'bare') current.bare = true;
    if (line === 'prunable' || line.startsWith('prunable ')) current.missing = true;
  }
  flush();

  return entries;
}

/**
 * `git worktree list` answering "this is not a repository".
 *
 * Tagged so the topology cache can remember a DEFINITIVE miss (a plain folder
 * will not become a repository between two sidebar builds) without hiding a
 * transient spawn failure, which must be retried immediately.
 */
export class NotARepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotARepositoryError';
  }
}

/** Every worktree of the repository `cwd` belongs to, primary first. */
export async function listWorktrees(cwd: string): Promise<WorktreeEntry[]> {
  const primaryRoot = await resolveProjectRoot(cwd);
  const listed = await runGit(['worktree', 'list', '--porcelain'], { cwd: primaryRoot, maxBuffer: 1024 * 1024 });
  if (listed.exitCode !== 0) {
    const message = listed.stderr.trim() || 'Failed to list git worktrees';
    throw /not a git repository/i.test(message) ? new NotARepositoryError(message) : new Error(message);
  }

  const canonicalPrimary = await canonicalPath(primaryRoot);
  const entries: WorktreeEntry[] = [];
  for (const entry of parseWorktreePorcelain(listed.stdout)) {
    const canonical = await canonicalPath(entry.path);
    entries.push({
      ...entry,
      path: canonical,
      isPrimary: canonical === canonicalPrimary,
      // A directory removed without `prune` answers `existsSync` false, and both
      // signals mean the same thing to a reader.
      missing: entry.missing || !existsSync(canonical),
    });
  }
  return entries;
}

/**
 * Whether `cwd` is inside a work tree at all.
 *
 * The check a plain directory fails, and the one every caller here needs before
 * it may talk about worktrees: `git worktree list` in a non-repository exits
 * non-zero, so without this a notes folder bound as a workspace reads as a
 * BROKEN repository rather than as one that has none.
 */
export async function isWorkTree(cwd: string): Promise<boolean> {
  const probe = await runGit(['rev-parse', '--is-inside-work-tree'], { cwd });
  return probe.exitCode === 0 && probe.stdout.trim() === 'true';
}

/** Whether `branch` is checked out in any worktree of this repository, and where. */
export async function findBranchInUse(cwd: string, branch: string): Promise<{ path: string } | null> {
  const entries = await listWorktrees(cwd);
  const hit = entries.find((entry) => entry.branch === branch);
  return hit ? { path: hit.path } : null;
}

export async function refExists(cwd: string, ref: string): Promise<boolean> {
  const probe = await runGit(['show-ref', '--verify', '--quiet', ref], { cwd });
  return probe.exitCode === 0;
}