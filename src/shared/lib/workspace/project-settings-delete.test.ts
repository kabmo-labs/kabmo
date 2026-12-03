/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Deleting a workspace folder: its sessions and files go, its project path is
 * tombstoned, and the folder's own workspace session state (panels, last
 * opened) goes with it. That last part is not a `sessions` row, so it has to
 * be deleted explicitly or a reused id inherits the old folder's panels.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { createDb, type DbClient } from '@kabmo-labs/kabmo-db/client';
import { deleteWorkspaceFolder } from '@/shared/lib/workspace/project-settings';
import { workspaceSessionId } from '@/shared/lib/workspace/workspace-session';
import { removeDir } from '@/test-support/remove-dir';

const SCHEMA = `
  CREATE TABLE workspace_folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    project_path TEXT
  );
  CREATE TABLE sessions (id TEXT PRIMARY KEY, folder_id INTEGER);
  CREATE TABLE files (id TEXT PRIMARY KEY, session_id TEXT);
  CREATE TABLE deleted_workspaces (project_path TEXT PRIMARY KEY);
  CREATE TABLE workspace_ui_state (workspace_id TEXT PRIMARY KEY, state TEXT NOT NULL DEFAULT '{}', updated_at DATETIME);
  CREATE TABLE last_opened_sessions (client_id TEXT PRIMARY KEY, session_id TEXT NOT NULL, updated_at DATETIME);
`;

let workRoot = '';
let dbCounter = 0;
const opened: DbClient[] = [];

beforeAll(() => {
  workRoot = mkdtempSync(path.join(os.tmpdir(), 'omp-project-delete-'));
});

afterAll(() => {
  for (const db of opened.splice(0)) db.raw.close();
  removeDir(workRoot);
});

async function freshDb(): Promise<DbClient> {
  const db = createDb(path.join(workRoot, `db-${dbCounter++}.sqlite`));
  opened.push(db);
  await db.exec(SCHEMA);
  return db;
}

async function insertFolder(db: DbClient, name: string, projectPath: string | null): Promise<number> {
  const result = await db.run('INSERT INTO workspace_folders (name, project_path) VALUES (?, ?)', [name, projectPath]);
  return result.lastID;
}

describe('deleteWorkspaceFolder', () => {
  test('returns false for an unknown folder', async () => {
    const db = await freshDb();
    expect(await deleteWorkspaceFolder(db, '404')).toBe(false);
  });

  test('tombstones the project path and cascades sessions, files and workspace state', async () => {
    const db = await freshDb();
    const id = await insertFolder(db, 'doomed', '/work/doomed');
    const other = await insertFolder(db, 'safe', '/work/safe');
    const workspaceId = workspaceSessionId(id);
    await db.run('INSERT INTO sessions (id, folder_id) VALUES (?, ?)', ['s1', id]);
    await db.run('INSERT INTO sessions (id, folder_id) VALUES (?, ?)', ['s2', other]);
    await db.run('INSERT INTO files (id, session_id) VALUES (?, ?)', ['f1', 's1']);
    await db.run('INSERT INTO files (id, session_id) VALUES (?, ?)', ['f2', 's2']);
    await db.run('INSERT INTO workspace_ui_state (workspace_id, state) VALUES (?, ?)', [workspaceId, '{"layout":{}}']);
    await db.run('INSERT INTO last_opened_sessions (client_id, session_id) VALUES (?, ?)', ['c1', workspaceId]);

    expect(await deleteWorkspaceFolder(db, String(id))).toBe(true);
    expect(await db.get('SELECT * FROM workspace_ui_state WHERE workspace_id = ?', [workspaceId])).toBeNull();
    expect(await db.get('SELECT * FROM last_opened_sessions WHERE session_id = ?', [workspaceId])).toBeNull();
    expect(await db.get('SELECT * FROM workspace_folders WHERE id = ?', [id])).toBeNull();
    expect(await db.get('SELECT * FROM sessions WHERE id = ?', ['s1'])).toBeNull();
    expect(await db.get('SELECT * FROM files WHERE id = ?', ['f1'])).toBeNull();
    expect(await db.get('SELECT * FROM sessions WHERE id = ?', ['s2'])).toBeTruthy();
    expect(await db.get('SELECT * FROM files WHERE id = ?', ['f2'])).toBeTruthy();
    const tombstone = await db.get<{ project_path: string }>('SELECT project_path FROM deleted_workspaces');
    expect(tombstone?.project_path).toBe('/work/doomed');
  });

  test('a folder without a project path is deleted without a tombstone', async () => {
    const db = await freshDb();
    const id = await insertFolder(db, 'unbound', null);
    expect(await deleteWorkspaceFolder(db, String(id))).toBe(true);
    expect(await db.all('SELECT * FROM deleted_workspaces')).toEqual([]);
  });
});
