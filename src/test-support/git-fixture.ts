/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A real `git` repository in a temp directory, for suites that read through
 * the real git binary (`git-log`, the per-file history route). Fixed author
 * and a monotonic clock so `--date-order` is deterministic.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { removeDir } from '@/test-support/remove-dir';

/**
 * Budget for a hook that SEEDS a repository.
 *
 * Each one runs a dozen `git` spawns back to back (`init`, `add`, `commit`,
 * `rev-parse`, …), and on a Windows runner a single spawn costs an order of
 * magnitude more than on Linux — measured: the diff fixture crossed Bun's
 * default 5 s hook budget on `Gates / Checks (Windows)` and the suite failed
 * with "a beforeEach/afterEach hook timed out", which names the wrong thing and
 * hides the cause. The budget is the fixture's, not the code's: every assertion
 * still runs on its own default timeout.
 */
export const GIT_FIXTURE_TIMEOUT_MS = 120_000;

/** Directories every `gitRepo()` made; `removeGitFixtures()` clears them. */
const dirs: string[] = [];

/** A temp directory, registered for `removeGitFixtures`. */
export function gitTempDir(prefix = 'kabmo-gitlog-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

export function removeGitFixtures(): void {
  for (const dir of dirs) removeDir(dir);
  dirs.length = 0;
}

/** Run `git` in `cwd`; throws with git's stderr on a non-zero exit. */
export function git(cwd: string, ...args: string[]): string {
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

/** Monotonic clock so commit dates — and therefore --date-order — are fixed. */
let clock = 0;

export function initGitRepo(dir: string): void {
  git(dir, 'init', '-q', '-b', 'main');
}

/** Write `dir`-relative `rel` with `content`, creating parent directories. */
export function writeGitFile(dir: string, rel: string, content: string): void {
  const full = path.join(dir, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

/** `git add -A` then `git commit -m message`. */
export function commitAll(dir: string, message: string): void {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', message);
}

/** Run `fn` with `MOCK` set to `value` (undefined removes it), restoring it after. */
export function withMock(value: string | undefined, fn: () => Promise<void>): Promise<void> {
  const previous = Bun.env.MOCK;
  if (value === undefined) delete Bun.env.MOCK;
  else Bun.env.MOCK = value;
  return fn().finally(() => {
    if (previous === undefined) delete Bun.env.MOCK;
    else Bun.env.MOCK = previous;
  });
}
