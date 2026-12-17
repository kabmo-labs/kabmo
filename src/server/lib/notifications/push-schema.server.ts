/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

export async function ensurePushSchema(db: DbClient): Promise<void> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      last_success_at INTEGER,
      failure_count INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS push_deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subscription_id TEXT,
      channel TEXT NOT NULL DEFAULT 'webpush',
      status TEXT NOT NULL,
      response_code INTEGER,
      error TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS notification_channels (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL DEFAULT 'ntfy',
      url TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT '',
      token TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL
    );
  `);
}
