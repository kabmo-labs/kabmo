/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Files panel's per-file `git_history` action at the route.
 *
 * `path` is client input and used to be interpolated into a shell string
 * inside double quotes, so a name holding `$( )` or a `"` ran as a command.
 * The operand now travels as its own argv element; these tests pin that, and
 * that a git refusal reaches the modal as an error instead of a silent row.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { action } from '@/server/routes/fs/action';
import { git, initGitRepo, writeGitFile } from '@/test-support/git-fixture';

/** The route's root allow-list accepts the repo root, so the probe lives there. */
const PROBE = path.join(process.cwd(), 'tmp-fs-history-probe');
const MARKER = path.join(process.cwd(), 'tmp-fs-history-PWNED');


async function post(filePath: string, root: string = PROBE) {
  const form = new FormData();
  form.set('root', root);
  form.set('repo', '.');
  form.set('actionType', 'git_history');
  form.set('path', filePath);
  const res = await action({ request: new Request('http://localhost/api/fs/action', { method: 'POST', body: form }) } as never);
  return { status: res.status, body: (await res.json()) as { success?: boolean; error?: string; data?: unknown[] } };
}

afterEach(() => {
  fs.rmSync(PROBE, { recursive: true, force: true });
  fs.rmSync(MARKER, { force: true });
});

describe('fs action git_history', () => {
  test('answers the commits that touched the file', async () => {
    fs.mkdirSync(PROBE, { recursive: true });
    initGitRepo(PROBE);
    writeGitFile(PROBE, 'a.txt', 'one\n');
    git(PROBE, 'add', '-A');
    git(PROBE, 'commit', '-q', '-m', 'first');
    fs.writeFileSync(path.join(PROBE, 'a.txt'), 'two\n');
    git(PROBE, 'commit', '-q', '-am', 'second');

    const { status, body } = await post('a.txt');
    expect(status).toBe(200);
    expect(body.data?.map((row) => row && typeof row === 'object' && 'message' in row ? row.message : null)).toEqual([
      'second',
      'first',
    ]);
  });

  test('a path holding a command substitution reaches git as text, not the shell', async () => {
    fs.mkdirSync(PROBE, { recursive: true });
    initGitRepo(PROBE);
    writeGitFile(PROBE, 'a.txt', 'one\n');
    git(PROBE, 'add', '-A');
    git(PROBE, 'commit', '-q', '-m', 'first');

    await post(`x $(touch ${MARKER}) x.txt`);
    expect(fs.existsSync(MARKER)).toBe(false);
  });

  test('a path holding a double quote reaches git as text, not the shell', async () => {
    fs.mkdirSync(PROBE, { recursive: true });
    initGitRepo(PROBE);
    writeGitFile(PROBE, 'a.txt', 'one\n');
    git(PROBE, 'add', '-A');
    git(PROBE, 'commit', '-q', '-m', 'first');

    await post(`a"; touch ${MARKER}; echo "`);
    expect(fs.existsSync(MARKER)).toBe(false);
  });

  test('a directory that is not a repository reports the reason', async () => {
    fs.mkdirSync(PROBE, { recursive: true });
    writeGitFile(PROBE, 'a.txt', 'one\n');
    // The probe sits inside the Kabmo checkout, which IS a repository; stop
    // git's upward walk before it finds the parent.
    const previous = Bun.env.GIT_CEILING_DIRECTORIES;
    Bun.env.GIT_CEILING_DIRECTORIES = process.cwd();
    try {
      const { body } = await post('a.txt');
      expect(body.error).toBe('Not a git repository');
      expect(body.success).toBeUndefined();
    } finally {
      if (previous === undefined) delete Bun.env.GIT_CEILING_DIRECTORIES;
      else Bun.env.GIT_CEILING_DIRECTORIES = previous;
    }
  });
});
