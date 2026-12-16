/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Revision arguments for the commit-history read, plus the existence check for
 * a ref chosen in the modal's branch dropdown.
 */

import { runGit } from '@kabmo-labs/kabmo-git/runner/git-run';
import { isValidCommitRef } from '@/shared/lib/fs/commit-ref';

export type CommitLogScope = 'head' | 'all' | 'ref';

export function commitRevisions(scope: CommitLogScope, ref?: string): string[] {
  if (scope === 'all') return ['--branches', '--remotes', '--tags', 'HEAD'];
  if (scope === 'ref' && ref) return [ref];
  return ['HEAD'];
}

export async function commitRefExists(targetDir: string, ref: string): Promise<boolean> {
  if (!isValidCommitRef(ref)) return false;
  if (ref === 'HEAD') return true;
  const out = await runGit(['show-ref', '--verify', '--quiet', ref], { cwd: targetDir, timeout: 5000 });
  return out.exitCode === 0 && !out.error;
}
