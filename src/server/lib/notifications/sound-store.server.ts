/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Uploaded notification sounds, stored once in SQLite beside the provider icons.
 *
 * A settings-blob data URL would be re-sent in the bootstrap to every page and
 * would race the settings modal's own writes. One row per sound keeps the
 * bytes behind their own route, and the settings keys hold only the choice
 * (`custom:<id>`), so switching between saved sounds never uploads again.
 */

import type { DbClient } from '@kabmo-labs/kabmo-db/client';

const NOTIFICATION_SOUND_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS notification_sounds (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    mime TEXT NOT NULL,
    bytes BLOB NOT NULL,
    byte_length INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
`;

export async function ensureNotificationSoundSchema(db: DbClient): Promise<void> {
  await db.exec(NOTIFICATION_SOUND_SCHEMA_SQL);
}

export interface NotificationSoundMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
  createdAt: number;
}

export interface StoredNotificationSound extends NotificationSoundMeta {
  bytes: Uint8Array;
}

interface NotificationSoundRow {
  id: string;
  name: string;
  mime: string;
  byte_length: number;
  created_at: number;
  bytes?: Uint8Array;
}

function metaFromRow(row: NotificationSoundRow): NotificationSoundMeta {
  return {
    id: row.id,
    name: row.name,
    mime: row.mime,
    size: row.byte_length,
    createdAt: row.created_at,
  };
}

export async function listNotificationSounds(db: DbClient): Promise<NotificationSoundMeta[]> {
  const rows = await db.all<NotificationSoundRow>(
    `SELECT id, name, mime, byte_length, created_at
       FROM notification_sounds
      ORDER BY created_at DESC, id ASC`,
  );
  return rows.map(metaFromRow);
}

export async function readNotificationSound(db: DbClient, id: string): Promise<StoredNotificationSound | null> {
  const row = await db.get<NotificationSoundRow>(
    'SELECT id, name, mime, bytes, byte_length, created_at FROM notification_sounds WHERE id = ?',
    [id],
  );
  if (!row?.bytes) return null;
  return { ...metaFromRow(row), bytes: row.bytes };
}

export async function writeNotificationSound(
  db: DbClient,
  input: { id: string; name: string; mime: string; bytes: Uint8Array; createdAt: number },
): Promise<NotificationSoundMeta> {
  await db.run(
    `INSERT INTO notification_sounds (id, name, mime, bytes, byte_length, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [input.id, input.name, input.mime, input.bytes, input.bytes.byteLength, input.createdAt],
  );
  return {
    id: input.id,
    name: input.name,
    mime: input.mime,
    size: input.bytes.byteLength,
    createdAt: input.createdAt,
  };
}

export async function deleteNotificationSound(db: DbClient, id: string): Promise<boolean> {
  const result = await db.run('DELETE FROM notification_sounds WHERE id = ?', [id]);
  return result.changes > 0;
}
