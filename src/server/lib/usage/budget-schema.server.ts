/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS usage_budgets (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL DEFAULT 'root',
    name TEXT NOT NULL DEFAULT '',
    scope_kind TEXT NOT NULL,
    scope_value TEXT NOT NULL DEFAULT '',
    period TEXT NOT NULL DEFAULT 'month',
    amount_usd REAL NOT NULL,
    thresholds TEXT NOT NULL DEFAULT '[50,80,100]',
    action TEXT NOT NULL DEFAULT 'warn',
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS usage_budget_state (
    budget_id TEXT NOT NULL,
    period_key TEXT NOT NULL,
    last_level INTEGER NOT NULL DEFAULT 0,
    last_notified_at INTEGER,
    PRIMARY KEY (budget_id, period_key)
  );
  CREATE TABLE IF NOT EXISTS usage_budget_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    budget_id TEXT NOT NULL,
    period_key TEXT NOT NULL,
    level INTEGER NOT NULL,
    spent_usd REAL NOT NULL,
    amount_usd REAL NOT NULL,
    message TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_usage_budget_alerts_budget
    ON usage_budget_alerts (budget_id, created_at);
`;

export async function ensureBudgetSchema(db: DbClient): Promise<void> {
  await db.exec(SCHEMA_SQL);
}
