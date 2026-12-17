/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The prompt-recall store: one row per prompt the operator sent, scoped to a
 * session or merged across all of them, newest first, duplicates collapsed.
 *
 * Runs against a throwaway SQLite file (never the developer's own database).
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb } from '@/server/db.server';
import { removeDir } from '@/test-support/remove-dir';
import { clearPromptHistory, deletePromptRecord, listPromptRecords, listPrompts, recordPrompt } from '@/server/lib/chat/prompt-history.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';

beforeEach(async () => {
  await isolateDb();
});

afterEach(async () => {
  await releaseDb();
});

describe('recordPrompt', () => {
  test('stores a prompt under its session', async () => {
    await recordPrompt('s1', 'first prompt');
    expect(await listPrompts('s1')).toEqual(['first prompt']);
  });

  test('trims the text and ignores an empty prompt', async () => {
    await recordPrompt('s1', '  padded  ');
    await recordPrompt('s1', '   ');
    expect(await listPrompts('s1')).toEqual(['padded']);
  });

  test('ignores a prompt with no session', async () => {
    await recordPrompt(null, 'orphan');
    expect(await listPrompts(null)).toEqual([]);
  });

  test('drops a repeat of the session\'s newest entry', async () => {
    await recordPrompt('s1', 'same');
    await recordPrompt('s1', 'same');
    const db = await getDb();
    const row = await db.get<{ count: number }>('SELECT COUNT(*) AS count FROM prompt_history');
    expect(row?.count).toBe(1);
  });

  test('keeps a repeat that is not the newest entry', async () => {
    await recordPrompt('s1', 'a');
    await recordPrompt('s1', 'b');
    await recordPrompt('s1', 'a');
    expect(await listPrompts('s1')).toEqual(['a', 'b']);
  });
});

describe('listPrompts', () => {
  test('answers newest first', async () => {
    await recordPrompt('s1', 'one');
    await recordPrompt('s1', 'two');
    await recordPrompt('s1', 'three');
    expect(await listPrompts('s1')).toEqual(['three', 'two', 'one']);
  });

  test('scopes to one session', async () => {
    await recordPrompt('s1', 'mine');
    await recordPrompt('s2', 'theirs');
    expect(await listPrompts('s1')).toEqual(['mine']);
  });

  test('merges every session when no session is named', async () => {
    await recordPrompt('s1', 'mine');
    await recordPrompt('s2', 'theirs');
    expect(await listPrompts(null)).toEqual(['theirs', 'mine']);
  });

  test('collapses the same text sent in two sessions to its newest occurrence', async () => {
    await recordPrompt('s1', 'shared');
    await recordPrompt('s2', 'other');
    await recordPrompt('s2', 'shared');
    expect(await listPrompts(null)).toEqual(['shared', 'other']);
  });

  test('honours the limit', async () => {
    await recordPrompt('s1', 'one');
    await recordPrompt('s1', 'two');
    await recordPrompt('s1', 'three');
    expect(await listPrompts('s1', 2)).toEqual(['three', 'two']);
  });
});

describe('listPromptRecords and deletion', () => {
  test('carries session, title and timestamp for the newest occurrence', async () => {
    const db = await getDb();
    await db.run('INSERT INTO chat_sessions (session_id, title, messages) VALUES (?, ?, ?)', ['s1', 'Parser work', '[]']);
    await recordPrompt('s1', 'old text');
    await recordPrompt('s2', 'newer text');
    const records = await listPromptRecords(null);
    expect(records.map((record) => record.text)).toEqual(['newer text', 'old text']);
    expect(records[1]).toMatchObject({ sessionId: 's1', sessionTitle: 'Parser work' });
    expect(records[1]?.createdAt).toBeGreaterThan(0);
  });

  test('resolves the workspace folder name and mock session title', async () => {
    const db = await getDb();
    const folder = await db.run('INSERT INTO workspace_folders (name) VALUES (?)', ['Kiwi']);
    const session = await db.run('INSERT INTO sessions (folder_id, title) VALUES (?, ?)', [folder.lastID, 'Mock chat']);
    await recordPrompt(String(session.lastID), 'from mock');
    const [record] = await listPromptRecords(null);
    expect(record).toMatchObject({ sessionTitle: 'Mock chat', workspaceName: 'Kiwi' });
  });

  test('resolves a recorded harness session title and its workspace folder', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kabmo-prompt-label-'));
    try {
      const db = await getDb();
      await db.run('INSERT INTO workspace_folders (name, project_path) VALUES (?, ?)', ['Acme', root]);
      await db.run(
        'INSERT INTO harness_sessions (session_id, harness, agent_session_id, cwd, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ['ses-acp', 'claude', 'ses-acp', root, 'Release planning', 1, 1],
      );
      // The chat overlay carries the placeholder `Session <uuid>` a real omp
      // chat gets on first open; it must not shadow the resolved title.
      await db.run(
        'INSERT INTO chat_sessions (session_id, title, messages) VALUES (?, ?, ?)',
        ['ses-acp', 'Session ses-acp', '[]'],
      );
      await recordPrompt('ses-acp', 'ship it');
      const [record] = await listPromptRecords(null);
      expect(record).toMatchObject({ sessionTitle: 'Release planning', workspaceName: 'Acme' });
    } finally {
      removeDir(root);
    }
  });

  test('deletes one prompt and reports a missing id', async () => {
    await recordPrompt('s1', 'one');
    const [record] = await listPromptRecords('s1');
    expect(record).toBeDefined();
    expect(await deletePromptRecord(record!.id)).toBe(true);
    expect(await deletePromptRecord(record!.id)).toBe(false);
    expect(await listPrompts('s1')).toEqual([]);
  });

  test('clears one session without touching another, and clears all', async () => {
    await recordPrompt('s1', 'mine');
    await recordPrompt('s2', 'theirs');
    expect(await clearPromptHistory('s1')).toBe(1);
    expect(await listPrompts(null)).toEqual(['theirs']);
    expect(await clearPromptHistory(null)).toBe(1);
    expect(await listPrompts(null)).toEqual([]);
  });
});
