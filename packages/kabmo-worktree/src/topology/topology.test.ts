/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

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

function entry(pathname: string, isPrimary = false): WorktreeEntry {
  return {
    path: fs.realpathSync(pathname),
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
  test('the deepest worktree containing the cwd wins', () => {
    const root = makeRoot();
    const outer = path.join(root, 'outer');
    const inner = path.join(outer, 'inner');
    fs.mkdirSync(path.join(inner, 'chat'), { recursive: true });

    const entries = [entry(root, true), entry(outer), entry(inner)];
    const info = worktreeForCanonicalCwd(
      entries,
      fs.realpathSync(path.join(inner, 'chat')),
      fs.realpathSync(root),
    );

    expect(info?.path).toBe(fs.realpathSync(inner));
    expect(info?.branch).toBe('inner');
  });

  test('a chat in the primary checkout or outside every worktree has no badge', () => {
    const root = makeRoot();
    const outside = makeRoot();
    fs.mkdirSync(path.join(root, 'worktree'), { recursive: true });

    const entries = [entry(root, true), entry(path.join(root, 'worktree'))];
    expect(worktreeForCanonicalCwd(entries, fs.realpathSync(root), fs.realpathSync(root))).toBeNull();
    expect(worktreeForCanonicalCwd(entries, fs.realpathSync(outside), fs.realpathSync(root))).toBeNull();
  });

  test('worktreeForCwd canonicalizes a symlinked cwd once', async () => {
    const root = makeRoot();
    const worktree = path.join(root, 'worktree');
    fs.mkdirSync(path.join(worktree, 'chat'), { recursive: true });
    const alias = path.join(root, 'alias');
    fs.symlinkSync(worktree, alias);

    const info = await worktreeForCwd([entry(root, true), entry(worktree)], path.join(alias, 'chat'), root);
    expect(info?.path).toBe(fs.realpathSync(worktree));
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

    expect(map.get('a')?.path).toBe(fs.realpathSync(worktree));
    expect(map.get('b')?.path).toBe(fs.realpathSync(worktree));
    expect(map.has('c')).toBe(false);
  });
});

describe('listWorktrees outside a repository', () => {
  test('answers a tagged NotARepositoryError', async () => {
    const plain = makeRoot();
    await expect(listWorktrees(plain)).rejects.toBeInstanceOf(NotARepositoryError);
  });
});
