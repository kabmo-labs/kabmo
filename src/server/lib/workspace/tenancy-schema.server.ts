/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Workspace tenancy: who owns a folder and which other accounts may use it.
 *
 * `owner_account_id` is added in place because an install may already hold
 * dozens of curated folders. Existing rows belong to the root account — the
 * only account that existed before this migration.
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

export async function ensureWorkspaceTenancySchema(db: DbClient): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_folder_shares (
      folder_id INTEGER NOT NULL REFERENCES workspace_folders(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (folder_id, account_id)
    );
    CREATE INDEX IF NOT EXISTS idx_workspace_folder_shares_account
      ON workspace_folder_shares (account_id, folder_id);
    CREATE TABLE IF NOT EXISTS workspace_folder_user_state (
      folder_id INTEGER NOT NULL REFERENCES workspace_folders(id) ON DELETE CASCADE,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      is_expanded INTEGER,
      is_pinned INTEGER,
      PRIMARY KEY (folder_id, account_id)
    );
  `);
  try {
    await db.exec("ALTER TABLE workspace_folders ADD COLUMN owner_account_id TEXT DEFAULT 'root'");
  } catch {
    // Already present.
  }
  await db.run("UPDATE workspace_folders SET owner_account_id = 'root' WHERE owner_account_id IS NULL OR owner_account_id = ''");
}
