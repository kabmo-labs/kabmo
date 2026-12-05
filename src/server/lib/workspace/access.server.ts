/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Who may see which workspace folder.
 *
 * Access is by PATH as well as by row because omp sessions are discovered from
 * a directory, not from a foreign key. One project path therefore belongs to
 * exactly one workspace row; sharing is the only way a second account gets the
 * same sessions.
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';
import { projectPathKey } from '@kabmo-labs/kabmo-omp/paths';

export interface WorkspaceFolderRow {
  id: number;
  name: string;
  is_expanded?: number | null;
  project_path?: string | null;
  model?: string | null;
  accent_color?: string | null;
  icon?: string | null;
  custom_icon_url?: string | null;
  is_pinned?: number | null;
  owner_account_id?: string | null;
}

export type FolderAccessKind = 'owner' | 'shared';

export interface FolderAccess {
  folder: WorkspaceFolderRow;
  access: FolderAccessKind;
}

const ACCESS_QUERY = `
  SELECT DISTINCT f.*
  FROM workspace_folders f
  LEFT JOIN workspace_folder_shares s ON s.folder_id = f.id
  WHERE f.owner_account_id = ? OR s.account_id = ?
  ORDER BY f.id ASC
`;

/** Every folder one account may render or use. */
export async function accessibleFolderRows(db: DbClient, accountId: string): Promise<WorkspaceFolderRow[]> {
  return db.all<WorkspaceFolderRow>(ACCESS_QUERY, [accountId, accountId]);
}

/** One folder and how the account reaches it, or null when it may not. */
export async function folderAccess(
  db: DbClient,
  accountId: string,
  folderId: string | number,
): Promise<FolderAccess | null> {
  const row = await db.get<WorkspaceFolderRow & { share_account: string | null }>(
    `SELECT f.*, s.account_id AS share_account
       FROM workspace_folders f
       LEFT JOIN workspace_folder_shares s ON s.folder_id = f.id AND s.account_id = ?
      WHERE f.id = ?`,
    [accountId, folderId],
  );
  if (!row) return null;
  if (row.owner_account_id === accountId) return { folder: row, access: 'owner' };
  if (row.share_account) return { folder: row, access: 'shared' };
  return null;
}

export async function ownedFolderRow(
  db: DbClient,
  accountId: string,
  folderId: string | number,
): Promise<WorkspaceFolderRow | null> {
  const row = await db.get<WorkspaceFolderRow>(
    'SELECT * FROM workspace_folders WHERE id = ? AND owner_account_id = ?',
    [folderId, accountId],
  );
  return row ?? null;
}

/** True when a path is inside one of the account's accessible workspaces. */
export async function canAccessProjectPath(
  db: DbClient,
  accountId: string,
  targetPath: string | null | undefined,
): Promise<boolean> {
  if (!targetPath) return false;
  const target = projectPathKey(targetPath);
  const rows = await accessibleFolderRows(db, accountId);
  return rows.some((row) => typeof row.project_path === 'string' && projectPathKey(row.project_path) === target);
}

/** Display names for the accounts a folder is shared with. */
export async function folderShares(
  db: DbClient,
  folderId: number,
): Promise<Array<{ accountId: string; name: string }>> {
  const rows = await db.all<{ account_id: string; name: string }>(
    `SELECT s.account_id, a.name
       FROM workspace_folder_shares s
       JOIN accounts a ON a.id = s.account_id
      WHERE s.folder_id = ?
      ORDER BY lower(a.name) ASC`,
    [folderId],
  );
  return rows.map((row) => ({ accountId: row.account_id, name: row.name }));
}
