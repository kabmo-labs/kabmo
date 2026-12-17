/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

export async function ensureStorageSchema(db: DbClient): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS storage_prunes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store TEXT NOT NULL,
      removed_count INTEGER NOT NULL,
      removed_bytes INTEGER NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
  `);
}
