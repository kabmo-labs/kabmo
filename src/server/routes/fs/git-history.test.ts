/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The commit modal's two reads over the HTTP routes: History stays on HEAD,
 * Graph walks all branches/remotes/tags. The routes are driven through their
 * real handlers because the scope choice lives in the request parsing, not in
 * `fetchGitCommits`.
 */

import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { action, loader } from '@/server/routes/fs/git';
import { removeDir } from '@/test-support/remove-dir';

const FIXTURE_ROOT = path.join(process.cwd(), 'tmp-test-git-history');
const repos: string[] = [];

function git(cwd: string, ...args: string[]): string {
  const result = Bun.spawnSync({ cmd: ['git', ...args], cwd });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString()}`);
  return result.stdout.toString().trim();
}

function makeRepo(): string {
  fs.mkdirSync(FIXTURE_ROOT, { recursive: true });
  const dir = fs.mkdtempSync(path.join(FIXTURE_ROOT, 'repo-'));
  repos.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.email', 'test@example.invalid');
  git(dir, 'config', 'user.name', 'Test');
  fs.writeFileSync(path.join(dir, 'base.txt'), 'base\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'base');
  git(dir, 'checkout', '-q', '-b', 'side');
  fs.writeFileSync(path.join(dir, 'side.txt'), 'side\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'side work');
  git(dir, 'checkout', '-q', 'main');
  fs.writeFileSync(path.join(dir, 'main.txt'), 'main\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'main work');
  return dir;
}

interface CommitPage {
  data?: Array<{ message: string }>;
  total?: number;
  ref?: string;
}

async function getPage(root: string, param: 'history' | 'graph', ref?: string): Promise<CommitPage> {
  const url = new URL('http://localhost/api/fs/git');
  url.searchParams.set('root', root);
  url.searchParams.set(param, '1');
  url.searchParams.set('limit', '20');
  if (ref) url.searchParams.set('ref', ref);
  const res = await loader({ request: new Request(url) } as never);
  return (await res.json()) as CommitPage;
}

async function postPage(root: string, actionType: 'history' | 'graph', ref?: string): Promise<CommitPage> {
  const form = new FormData();
  form.set('root', root);
  form.set('repo', '.');
  form.set('actionType', actionType);
  form.set('limit', '20');
  if (ref) form.set('ref', ref);
  const res = await action({ request: new Request('http://localhost/api/fs/git', { method: 'POST', body: form }) } as never);
  return (await res.json()) as CommitPage;
}

afterAll(() => {
  for (const dir of repos) removeDir(dir);
  removeDir(FIXTURE_ROOT);
});

describe('commit modal scope over the git routes', () => {
  test('GET history stays on HEAD while graph includes the unmerged branch', async () => {
    const repo = makeRepo();
    const history = await getPage(repo, 'history');
    const graph = await getPage(repo, 'graph');
    expect(history.data?.map((c) => c.message)).toEqual(['main work', 'base']);
    expect(history.total).toBe(2);
    expect(graph.data?.map((c) => c.message).sort()).toEqual(['base', 'main work', 'side work']);
    expect(graph.total).toBe(3);
  });

  test('POST history stays on HEAD while graph includes the unmerged branch', async () => {
    const repo = makeRepo();
    const history = await postPage(repo, 'history');
    const graph = await postPage(repo, 'graph');
    expect(history.data?.map((c) => c.message)).toEqual(['main work', 'base']);
    expect(history.total).toBe(2);
    expect(graph.data?.map((c) => c.message).sort()).toEqual(['base', 'main work', 'side work']);
    expect(graph.total).toBe(3);
  });

  test('GET ref reads the selected branch without changing the workspace branch', async () => {
    const repo = makeRepo();
    const history = await getPage(repo, 'history', 'refs/heads/side');
    const graph = await getPage(repo, 'graph', 'refs/heads/side');
    expect(history.data?.map((c) => c.message)).toEqual(['side work', 'base']);
    expect(history.total).toBe(2);
    expect(history.ref).toBe('refs/heads/side');
    expect(graph.data?.map((c) => c.message)).toEqual(['side work', 'base']);
    expect(git(repo, 'symbolic-ref', '--short', 'HEAD')).toBe('main');
  });

  test('POST ref reads the selected branch without changing the workspace branch', async () => {
    const repo = makeRepo();
    const history = await postPage(repo, 'history', 'refs/heads/side');
    const graph = await postPage(repo, 'graph', 'refs/heads/side');
    expect(history.data?.map((c) => c.message)).toEqual(['side work', 'base']);
    expect(history.total).toBe(2);
    expect(history.ref).toBe('refs/heads/side');
    expect(graph.data?.map((c) => c.message)).toEqual(['side work', 'base']);
    expect(git(repo, 'symbolic-ref', '--short', 'HEAD')).toBe('main');
  });
});
