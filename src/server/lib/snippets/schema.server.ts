/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS prompt_snippets (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL DEFAULT 'root',
    scope TEXT NOT NULL DEFAULT 'user',
    workspace_id TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (account_id, scope, workspace_id, name)
  );
  CREATE INDEX IF NOT EXISTS idx_prompt_snippets_owner
    ON prompt_snippets (account_id, scope, workspace_id);
`;

export async function ensureSnippetSchema(db: DbClient): Promise<void> {
  await db.exec(SCHEMA_SQL);
}
