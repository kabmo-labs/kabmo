/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The two READ actions that travel through the POST action path: a page of
 * commit history / graph, and a file diff for one commit.
 *
 * Split from `git-actions.ts` because they answer with a page rather than
 * performing a mutation, and because the file is at the repo's line ceiling
 * without them. Both were inline branches in `routes/fs/git.ts`.
 */

import { COMMIT_PAGE_SIZE } from '@/shared/lib/fs/commit-page';
import { runGit } from '@kabmo-labs/kabmo-git/runner/git-run';
import { fetchFileDiff, fetchGitCommits } from '@/server/lib/fs/git-log';
import { fetchWorkingFileDiff } from '@/server/lib/fs/git-diff';

export interface GitReadResult {
  success: true;
  type?: string;
  data?: unknown[];
  hasMore?: boolean;
  total?: number;
  limit?: number;
  skip?: number;
  ref?: string;
  diff?: string;
}

/** A page of commits, as the history and graph buttons ask for it. */
export async function fetchCommitsPage(
  targetDir: string,
  type: 'history' | 'graph',
  formData: FormData,
): Promise<GitReadResult> {
  const limit = parseInt((formData.get('limit') as string) || String(COMMIT_PAGE_SIZE), 10);
  const skip = parseInt((formData.get('skip') as string) || '0', 10);
  const ref = ((formData.get('ref') as string) || '').trim() || undefined;
  const scope = ref ? 'ref' : type === 'graph' ? 'all' : 'head';
  const result = await fetchGitCommits(targetDir, limit, skip, scope, ref);
  return {
    success: true,
    type,
    data: result.commits,
    hasMore: result.hasMore,
    total: result.total,
    limit,
    skip,
    ref,
  };
}

/** One row of the Files panel's per-file history modal. */
export interface FileHistoryRow {
  hash: string;
  author: string;
  time: string;
  message: string;
}

export type FileHistoryResult =
  | { success: true; type: 'history'; data: FileHistoryRow[] }
  | { error: string; status: number };

/**
 * The newest 50 commits that touched one file, for the file row's History modal.
 *
 * The path travels as its own argv element. It is client input, and building
 * this as a shell string (`-- "${path}"`) let a name holding `$( )` or a `"`
 * run as a command on the server.
 */
export async function fetchFileHistory(targetDir: string, file: string): Promise<FileHistoryResult> {
  const history = await runGit(
    ['log', '-n', '50', '--date-order', '--pretty=format:|~|%h|~|%an|~|%ar|~|%s', '--', file],
    { cwd: targetDir, maxBuffer: 1024 * 1024 },
  );
  if (history.exitCode !== 0) {
    return {
      error: history.stderr.includes('not a git repository')
        ? 'Not a git repository'
        : history.stderr.trim() || 'Could not read the file history',
      status: 400,
    };
  }
  const data = history.stdout.split('\n').filter(Boolean).map((line) => {
    const parts = line.split('|~|');
    return { hash: parts[1] ?? '', author: parts[2] ?? '', time: parts[3] ?? '', message: parts[4] ?? '' };
  });
  return { success: true, type: 'history', data };
}

/**
 * A file's patch — either from one commit (`commit_diff`) or from the working
 * tree / index (`file_diff`).
 *
 * `full=1` is the commit modal's "Expand all context": git's default patch is
 * three lines around the change, so the button needs a re-read rather than a
 * client-side expansion of a payload that holds nothing more.
 */
export async function fetchDiffActions(
  targetDir: string,
  type: 'commit_diff' | 'file_diff',
  formData: FormData,
): Promise<GitReadResult> {
  if (type === 'commit_diff') {
    const hash = (formData.get('hash') as string) || '';
    const file = (formData.get('file') as string) || '';
    const full = formData.get('full') === '1';
    const diff = await fetchFileDiff(targetDir, hash, file, full);
    return { success: true, diff };
  }
  const file = (formData.get('file') as string) || '';
  const staged = formData.get('staged') === '1' || formData.get('staged') === 'true';
  const diffData = await fetchWorkingFileDiff(targetDir, file, staged);
  return { success: true, ...diffData };
}
