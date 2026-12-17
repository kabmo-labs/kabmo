/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS run_rollup (
    session_file TEXT NOT NULL,
    run_index INTEGER NOT NULL,
    session_id TEXT NOT NULL,
    project TEXT NOT NULL DEFAULT '',
    harness TEXT NOT NULL DEFAULT 'omp-rpc',
    provider TEXT,
    model TEXT,
    started_at INTEGER,
    duration_ms INTEGER,
    outcome TEXT NOT NULL DEFAULT 'finish',
    tool_calls INTEGER NOT NULL DEFAULT 0,
    tool_failures INTEGER NOT NULL DEFAULT 0,
    tools TEXT NOT NULL DEFAULT '{}',
    tokens INTEGER,
    cost_total REAL,
    unpriced INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (session_file, run_index)
  );
  CREATE INDEX IF NOT EXISTS idx_run_rollup_started ON run_rollup (started_at);
  CREATE INDEX IF NOT EXISTS idx_run_rollup_project ON run_rollup (project);
  CREATE TABLE IF NOT EXISTS analytics_index_file (
    session_file TEXT PRIMARY KEY,
    size INTEGER NOT NULL,
    mtime_ms REAL NOT NULL,
    indexed_at INTEGER NOT NULL
  );
`;

export async function ensureAnalyticsSchema(db: DbClient): Promise<void> {
  await db.exec(SCHEMA_SQL);
}
