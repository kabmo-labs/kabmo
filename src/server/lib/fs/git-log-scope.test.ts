/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Commit scope against a real repository: history reads HEAD only, graph reads
 * every branch/remote/tag plus HEAD, without turning stash entries into graph
 * commits.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fetchGitCommits } from '@/server/lib/fs/git-log';
import { removeDir } from '@/test-support/remove-dir';

const SEED_TIMEOUT_MS = 120_000;
const tempDirs: string[] = [];

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-gitlog-scope-'));
  tempDirs.push(dir);
  return dir;
}

let clock = 0;

function git(cwd: string, ...args: string[]): string {
  const stamp = new Date(Date.UTC(2024, 0, 1, 0, 0, clock++)).toISOString();
  const result = Bun.spawnSync({
    cmd: ['git', ...args],
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid',
      GIT_AUTHOR_DATE: stamp,
      GIT_COMMITTER_DATE: stamp,
    },
  });
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString()}`);
  }
  return result.stdout.toString();
}

function write(dir: string, rel: string, content: string): void {
  fs.writeFileSync(path.join(dir, rel), content);
}

function commitAll(dir: string, message: string): void {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', message);
}

afterAll(() => {
  for (const dir of tempDirs) removeDir(dir);
});

describe('fetchGitCommits scope', () => {
  const repo = tempDir();

  beforeAll(() => {
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, 'config', 'user.email', 'test@example.invalid');
    git(repo, 'config', 'user.name', 'Test');
    write(repo, 'base.txt', 'base\n');
    commitAll(repo, 'base');
    git(repo, 'checkout', '-q', '-b', 'side');
    write(repo, 'side.txt', 'side\n');
    commitAll(repo, 'side work');
    git(repo, 'checkout', '-q', 'main');
    write(repo, 'main.txt', 'main\n');
    commitAll(repo, 'main work');
    write(repo, 'base.txt', 'dirty\n');
    git(repo, 'stash', 'push', '-q', '-m', 'stash only');
  }, SEED_TIMEOUT_MS);

  test('head follows the active branch and ignores unmerged branches', async () => {
    const page = await fetchGitCommits(repo, 20, 0);
    expect(page.commits.map((c) => c.message)).toEqual(['main work', 'base']);
    expect(page.total).toBe(2);
    expect(page.hasMore).toBe(false);
  });

  test('all includes unmerged branches and excludes stash entries', async () => {
    const page = await fetchGitCommits(repo, 20, 0, 'all');
    expect(page.commits.map((c) => c.message).sort()).toEqual(['base', 'main work', 'side work']);
    expect(page.total).toBe(3);
    expect(page.hasMore).toBe(false);
  });

  test('all pagination walks the ref union without repeating boundary commits', async () => {
    const first = await fetchGitCommits(repo, 2, 0, 'all');
    const second = await fetchGitCommits(repo, 2, 2, 'all');
    expect(first.commits).toHaveLength(2);
    expect(first.hasMore).toBe(true);
    expect(second.commits).toHaveLength(1);
    expect(second.hasMore).toBe(false);
    expect(second.total).toBe(3);
    const seen = new Set([...first.commits, ...second.commits].map((c) => c.hash));
    expect(seen.size).toBe(3);
  });
});
