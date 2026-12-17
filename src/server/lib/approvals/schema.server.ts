/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

export async function ensureApprovalPolicySchema(db: DbClient): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS approval_policies (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL DEFAULT 'root',
      workspace_root TEXT NOT NULL,
      repo TEXT NOT NULL DEFAULT '',
      tool TEXT NOT NULL,
      decision TEXT NOT NULL,
      match_kind TEXT NOT NULL DEFAULT 'command',
      pattern TEXT NOT NULL DEFAULT '',
      harness TEXT,
      created_at INTEGER NOT NULL,
      last_used_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_approval_policies_workspace
      ON approval_policies (workspace_root, tool);
  `);
}
