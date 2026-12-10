/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { canonicalPath } from '@kabmo-labs/kabmo-fs/canonical';
import {
  invalidateWorktreeTopology,
  sessionWorktreeMap,
  worktreeForCanonicalCwd,
  worktreeForCwd,
} from './topology';
import { listWorktrees, NotARepositoryError, type WorktreeEntry } from './list';

const roots: string[] = [];

function makeRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-topology-'));
  roots.push(dir);
  return dir;
}

/**
 * An entry the way `listWorktrees` builds it: `canonicalPath` is the resolver the
 * comparison itself uses. `fs.realpathSync` is NOT interchangeable on Windows —
 * it answers the 8.3 SHORT spelling while `fs/promises.realpath` answers the
 * long one, so fixtures built with the sync flavour never matched the canonical
 * cwd and the lookup answered `undefined`/`null`.
 */
async function entry(pathname: string, isPrimary = false): Promise<WorktreeEntry> {
  return {
    path: await canonicalPath(pathname),
    branch: isPrimary ? 'main' : path.basename(pathname),
    head: 'abc123',
    detached: false,
    missing: false,
    isPrimary,
  };
}

function git(args: string[], cwd: string): void {
  const result = Bun.spawnSync({ cmd: ['git', ...args], cwd, stdout: 'pipe', stderr: 'pipe' });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString() || `git ${args.join(' ')} failed`);
}

/** A repository with one linked worktree under the same temp base. */
function repoWithWorktree(): { base: string; repo: string; worktree: string } {
  const base = makeRoot();
  const repo = path.join(base, 'repo');
  const worktree = path.join(base, 'wt');
  fs.mkdirSync(repo, { recursive: true });
  git(['init', '-q', '-b', 'main'], repo);
  git(['config', 'user.email', 'test@example.invalid'], repo);
  git(['config', 'user.name', 'Test'], repo);
  fs.writeFileSync(path.join(repo, 'README.md'), 'bench\n');
  git(['add', '.'], repo);
  git(['commit', '-q', '-m', 'init'], repo);
  git(['worktree', 'add', '-q', '-b', 'wt-branch', worktree], repo);
  return { base, repo, worktree };
}

beforeEach(() => {
  void invalidateWorktreeTopology();
});

afterAll(() => {
  while (roots.length > 0) fs.rmSync(roots.pop() as string, { recursive: true, force: true });
});

describe('worktreeForCanonicalCwd', () => {
  test('the deepest worktree containing the cwd wins', async () => {
    const root = makeRoot();
    const outer = path.join(root, 'outer');
    const inner = path.join(outer, 'inner');
    fs.mkdirSync(path.join(inner, 'chat'), { recursive: true });

    const entries = await Promise.all([entry(root, true), entry(outer), entry(inner)]);
    const info = worktreeForCanonicalCwd(
      entries,
      await canonicalPath(path.join(inner, 'chat')),
      await canonicalPath(root),
    );

    expect(info?.path).toBe(await canonicalPath(inner));
    expect(info?.branch).toBe('inner');
  });

  test('a chat in the primary checkout or outside every worktree has no badge', async () => {
    const root = makeRoot();
    const outside = makeRoot();
    fs.mkdirSync(path.join(root, 'worktree'), { recursive: true });

    const entries = await Promise.all([entry(root, true), entry(path.join(root, 'worktree'))]);
    expect(worktreeForCanonicalCwd(entries, await canonicalPath(root), await canonicalPath(root))).toBeNull();
    expect(worktreeForCanonicalCwd(entries, await canonicalPath(outside), await canonicalPath(root))).toBeNull();
  });

  test('worktreeForCwd canonicalizes a symlinked cwd once', async () => {
    const root = makeRoot();
    const worktree = path.join(root, 'worktree');
    fs.mkdirSync(path.join(worktree, 'chat'), { recursive: true });
    const alias = path.join(root, 'alias');
    fs.symlinkSync(worktree, alias);

    const entries = await Promise.all([entry(root, true), entry(worktree)]);
    const info = await worktreeForCwd(entries, path.join(alias, 'chat'), root);
    expect(info?.path).toBe(await canonicalPath(worktree));
  });
});

describe('sessionWorktreeMap', () => {
  test('every session in one worktree resolves from a single unique cwd', async () => {
    const { repo, worktree } = repoWithWorktree();
    fs.mkdirSync(path.join(worktree, 'chat'), { recursive: true });

    const map = await sessionWorktreeMap(repo, [
      { id: 'a', cwd: path.join(worktree, 'chat') },
      { id: 'b', cwd: path.join(worktree, 'chat') },
      { id: 'c', cwd: repo },
    ]);

    const expected = await canonicalPath(worktree);
    expect(map.get('a')?.path).toBe(expected);
    expect(map.get('b')?.path).toBe(expected);
    expect(map.has('c')).toBe(false);
  });
});

describe('listWorktrees outside a repository', () => {
  test('answers a tagged NotARepositoryError', async () => {
    const plain = makeRoot();
    await expect(listWorktrees(plain)).rejects.toBeInstanceOf(NotARepositoryError);
  });
});
