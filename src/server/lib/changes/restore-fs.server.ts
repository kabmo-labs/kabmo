/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Filesystem side of restore: snapshot the current targets for the planner and
 * apply the planned writes/deletes atomically after re-validating every target
 * against the workspace root.
 *
 * The planner already refuses traversal and symlinks; this module is the second
 * line: it lstats each component under the root immediately before touching the
 * tree, follows the real root with `realpath`, and writes through
 * `writeFileAtomic` (sibling temp file + rename) so a crash never leaves a
 * half-written file.
 */

import fsp from 'node:fs/promises';
import path from 'node:path';
import { writeFileAtomic } from '@kabmo-labs/kabmo-fs/config/atomic-write';
import {
  isRestorePathInside,
  isRestorePathStrictlyInside,
  normalizeRestorePath,
  restoreAncestors,
} from '@/shared/lib/changes/restore-path';
import type { RestoreAction, RestoreCurrentEntry } from '@/shared/lib/changes/restore-types';
import { contentHash } from '@/shared/lib/fs/content-hash';

export class RestoreFsError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'RestoreFsError';
    this.status = status;
    this.code = code;
  }
}

async function lstatSafe(target: string) {
  try {
    return await fsp.lstat(target);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw error;
  }
}

/**
 * Record the state of `target` (and its ancestor chain under the root) into the
 * planner's snapshot. Missing components are `{ exists: false }`; files carry
 * their text and SHA-256 digest so drift conflicts compare content, never mtime.
 */
export async function snapshotRestoreTarget(
  root: string,
  target: string,
  current: Record<string, RestoreCurrentEntry>,
  symlinks: Set<string>,
): Promise<void> {
  if (!isRestorePathStrictlyInside(root, target)) return;
  const chain = [...restoreAncestors(root, target), target];
  for (const component of chain) {
    const isTarget = component === target;
    if (!isTarget && Object.prototype.hasOwnProperty.call(current, component)) {
      if (current[component]?.kind === 'symlink') return;
      continue;
    }
    let info;
    try {
      info = await fsp.lstat(component);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        current[component] = { exists: false };
        continue;
      }
      current[component] = { exists: true, kind: 'file', digest: undefined };
      continue;
    }
    if (info.isSymbolicLink()) {
      symlinks.add(component);
      current[component] = { exists: true, kind: 'symlink' };
      return;
    }
    if (info.isDirectory()) {
      current[component] = { exists: true, kind: 'directory' };
      continue;
    }
    if (info.isFile()) {
      if (!isTarget) {
        current[component] = { exists: true, kind: 'file' };
        continue;
      }
      const text = await Bun.file(component).text().catch(() => undefined);
      current[component] = text === undefined
        ? { exists: true, kind: 'file', digest: undefined }
        : { exists: true, kind: 'file', content: text, digest: await contentHash(text) };
      continue;
    }
    current[component] = { exists: true, kind: 'file', digest: undefined };
  }
}

async function assertSafeTarget(
  root: string,
  realRoot: string,
  target: string,
  purpose: 'write' | 'delete' | 'mkdir',
): Promise<void> {
  if (!isRestorePathStrictlyInside(root, target)) {
    throw new RestoreFsError(403, 'outside-root', `${target} is outside the session workspace.`);
  }
  const chain = [...restoreAncestors(root, target), target];
  for (const component of chain) {
    const info = await lstatSafe(component);
    if (!info) continue;
    if (info.isSymbolicLink()) {
      throw new RestoreFsError(409, 'symlink', `${component} is a symlink; refusing to write through or replace it.`);
    }
    const isTarget = component === target;
    if (!isTarget && !info.isDirectory()) {
      throw new RestoreFsError(409, 'parent-not-directory', `${component} is not a directory.`);
    }
    if (isTarget && info.isDirectory() && purpose !== 'mkdir') {
      throw new RestoreFsError(409, 'is-directory', `${component} is a directory, not a file.`);
    }
  }
  const parent = path.posix.dirname(target);
  const realParentRaw = await fsp.realpath(parent).catch(() => null);
  if (realParentRaw) {
    const realParent = normalizeRestorePath(realParentRaw) ?? realParentRaw;
    if (!isRestorePathInside(realRoot, realParent)) {
      throw new RestoreFsError(403, 'outside-root', `${target} resolves outside the workspace root.`);
    }
  }
}

/** Apply the planner's mkdir/write/delete actions in order. */
export async function applyRestoreFiles(
  root: string,
  actions: readonly RestoreAction[],
): Promise<RestoreAction[]> {
  const realRootRaw = await fsp.realpath(root).catch(() => null);
  if (!realRootRaw) throw new RestoreFsError(404, 'no-workspace', 'The session workspace no longer exists.');
  const realRoot = normalizeRestorePath(realRootRaw) ?? realRootRaw;
  const rootInfo = await fsp.stat(root).catch(() => null);
  if (!rootInfo?.isDirectory()) throw new RestoreFsError(404, 'no-workspace', 'The session workspace is not a directory.');

  const applied: RestoreAction[] = [];
  for (const action of actions) {
    if (action.kind === 'mkdir') {
      await assertSafeTarget(root, realRoot, action.path, 'mkdir');
      await fsp.mkdir(action.path, { recursive: true });
      const info = await fsp.lstat(action.path).catch(() => null);
      if (!info?.isDirectory() || info.isSymbolicLink()) {
        throw new RestoreFsError(409, 'unsafe-root', `${action.path} could not be created as a directory.`);
      }
      applied.push(action);
      continue;
    }
    if (action.kind === 'write') {
      await assertSafeTarget(root, realRoot, action.path, 'write');
      await writeFileAtomic(action.path, action.content);
      applied.push(action);
      continue;
    }
    if (action.kind === 'delete') {
      await assertSafeTarget(root, realRoot, action.path, 'delete');
      const info = await lstatSafe(action.path);
      if (!info) continue;
      await fsp.unlink(action.path);
      applied.push(action);
    }
  }
  return applied;
}
