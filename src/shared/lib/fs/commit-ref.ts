/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Commit ref names the history / graph modal can read.
 *
 * A ref is sent as a full refname so a local branch and a remote branch with
 * the same short name stay distinct, and so the server can reject anything that
 * is not a real branch/remote/tag without parsing user text.
 */

export const HEAD_REF = 'HEAD';

export function localBranchRef(name: string): string {
  return `refs/heads/${name}`;
}

export function remoteBranchRef(name: string): string {
  return `refs/remotes/${name}`;
}

export function isValidCommitRef(ref: string): boolean {
  if (ref === HEAD_REF) return true;
  if (!/^refs\/(?:heads|remotes|tags)\//.test(ref)) return false;
  if (/[\s\0~^:?*\[\\]/.test(ref)) return false;
  return !ref.endsWith('/') && !ref.endsWith('.') && !ref.includes('..') && !ref.includes('@{');
}
