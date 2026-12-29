/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `fetchFileDiff` — one file's patch in one commit, read from a real repository.
 *
 * The operand is client input (`file`, `hash` come straight off a form), so the
 * two injection cases pin that a name holding `$( )` or a `"` reaches git as
 * text. The unknown-revision cases pin the other rule this file has broken: a
 * real repository that cannot answer must say so, never hand back a patch
 * nobody committed.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { fetchFileDiff } from '@/server/lib/fs/git-log';
import {
  GIT_FIXTURE_TIMEOUT_MS,
  commitAll,
  git,
  gitTempDir,
  initGitRepo,
  removeGitFixtures,
  withMock,
  writeGitFile,
} from '@/test-support/git-fixture';

afterAll(removeGitFixtures);

describe('fetchFileDiff commit patches', () => {
  const repo = gitTempDir('kabmo-gitdiff-');
  let addedHash = '';
  let deletedHash = '';
  let renameHash = '';

  beforeAll(() => {
    initGitRepo(repo);
    writeGitFile(repo, 'base.txt', 'base\n');
    commitAll(repo, 'base');
    writeGitFile(repo, 'added.txt', 'added\n');
    commitAll(repo, 'add');
    addedHash = git(repo, 'rev-parse', 'HEAD').trim();
    writeGitFile(repo, 'gone.txt', 'g1\ng2\n');
    commitAll(repo, 'add gone');
    git(repo, 'rm', '-q', 'gone.txt');
    commitAll(repo, 'remove gone');
    deletedHash = git(repo, 'rev-parse', 'HEAD').trim();
    writeGitFile(repo, 'old.txt', 'renamed content\n');
    commitAll(repo, 'add old');
    git(repo, 'mv', 'old.txt', 'new.txt');
    commitAll(repo, 'rename old');
    renameHash = git(repo, 'rev-parse', 'HEAD').trim();
  }, GIT_FIXTURE_TIMEOUT_MS);

  test('an added file yields its creation patch', async () => {
    const diff = await fetchFileDiff(repo, addedHash, 'added.txt');
    expect(diff).toContain('new file mode');
    expect(diff).toContain('+added');
  });

  test('a deleted file yields its removal patch', async () => {
    const diff = await fetchFileDiff(repo, deletedHash, 'gone.txt');
    expect(diff).toContain('deleted file mode');
    expect(diff).toContain('-g1');
    expect(diff).toContain('-g2');
  });

  test('a numstat rename path is resolved to the new name', async () => {
    const diff = await fetchFileDiff(repo, renameHash, 'old.txt => new.txt');
    expect(diff).toContain('renamed content');
  });

  test('a blank context line inside the patch survives', async () => {
    writeGitFile(repo, 'blank.txt', 'one\n\ntwo\n');
    commitAll(repo, 'add blank');
    writeGitFile(repo, 'blank.txt', 'one\n\nTWO\n');
    commitAll(repo, 'edit blank');
    const edit = git(repo, 'rev-parse', 'HEAD').trim();
    const diff = await fetchFileDiff(repo, edit, 'blank.txt');
    expect(diff).toContain('\n \n-two\n+TWO');
  });

  test('an unknown revision in real mode is reported, never replaced by an invented patch', async () => {
    await withMock(undefined, async () => {
      expect(fetchFileDiff(repo, 'deadbeefdeadbeef', 'nope.txt')).rejects.toThrow(
        'No patch found for "nope.txt" in deadbeef',
      );
    });
  });

  test('MOCK mode keeps the readable stub for an unknown revision', async () => {
    await withMock('true', async () => {
      const diff = await fetchFileDiff(repo, 'deadbeefdeadbeef', 'nope.txt');
      expect(diff).toContain('// File: nope.txt');
      expect(diff).toContain('// Commit: deadbeef');
    });
  });

  test('a file operand holding a command substitution reaches git as text, not the shell', async () => {
    const marker = path.join(repo, 'PWNED');
    await fetchFileDiff(repo, addedHash, `x $(touch ${marker}) x.txt`).catch(() => {});
    expect(fs.existsSync(marker)).toBe(false);
  });

  test('a file operand holding a double quote reaches git as text, not the shell', async () => {
    const marker = path.join(repo, 'PWNED');
    await fetchFileDiff(repo, addedHash, `a"; touch ${marker}; echo "`).catch(() => {});
    expect(fs.existsSync(marker)).toBe(false);
  });
});
