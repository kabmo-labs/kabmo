/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Validate a directory before binding it as a workspace root.
 *
 * `stat` alone is not enough: on macOS TCC allows metadata for `~/Documents`
 * while denying the directory read with EPERM, so a workspace bound on stat
 * alone is accepted and then fails on its first listing. `access(R_OK | X_OK)`
 * asks the same permission gate the read goes through.
 */

import fs from 'fs';
import { isPermissionDenied, permissionDenied } from '@/server/lib/fs/permission';

export type WorkspaceDirectoryCheck =
  | { ok: true }
  | { ok: false; status: number; error: string; code: string };

export async function checkWorkspaceDirectory(target: string, shown: string): Promise<WorkspaceDirectoryCheck> {
  try {
    if (!(await Bun.file(target).stat()).isDirectory()) {
      return { ok: false, status: 400, error: `Not a directory: ${shown}`, code: 'not_a_directory' };
    }
  } catch (error) {
    if (isPermissionDenied(error)) {
      return { ok: false, status: 403, ...permissionDenied(shown) };
    }
    return { ok: false, status: 400, error: `Directory does not exist: ${shown}`, code: 'directory_not_found' };
  }

  try {
    await fs.promises.access(target, fs.constants.R_OK | fs.constants.X_OK);
  } catch (error) {
    if (isPermissionDenied(error)) {
      return { ok: false, status: 403, ...permissionDenied(shown) };
    }
    return { ok: false, status: 400, error: `Cannot read directory: ${shown}`, code: 'unreadable' };
  }

  return { ok: true };
}
