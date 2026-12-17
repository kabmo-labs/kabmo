/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';
import { ensureStorageSchema } from '@/server/lib/storage/schema.server';
import {
  applyRetention,
  buildStorageReport,
  compactDatabase,
  findOrphanBlobs,
  planRetention,
} from '@/server/lib/storage/storage.server';

let root: string;

beforeEach(async () => {
  await isolateDb();
  await ensureStorageSchema(await getDb());
  root = mkdtempSync(join(tmpdir(), 'kabmo-storage-'));
  Bun.env.KABMO_DATA_DIR = root;
});

afterEach(async () => {
  delete Bun.env.KABMO_DATA_DIR;
  await releaseDb();
  removeDir(root);
});

describe('storage inventory and retention', () => {
  test('report lists bounded groups, orphan blobs and protected stores', async () => {
    const session = join(root, 'changes', 's1');
    mkdirSync(join(session, 'blobs'), { recursive: true });
    writeFileSync(join(session, 'changes.jsonl'), [
      JSON.stringify({ type: 'change', path: 'a.ts', before: 'ref', after: null }),
    ].join('\n'));
    writeFileSync(join(session, 'blobs', 'ref'), 'used');
    writeFileSync(join(session, 'blobs', 'orphan'), 'dangling');
    mkdirSync(join(root, 'wiki'), { recursive: true });
    writeFileSync(join(root, 'wiki', 'old.md'), 'old');
    const old = new Date(Date.now() - 40 * 24 * 3600 * 1000);
    utimesSync(join(root, 'wiki', 'old.md'), old, old);

    expect(findOrphanBlobs().files.map((file) => basename(file))).toEqual(['orphan']);
    const report = await buildStorageReport();
    expect(report.groups.some((group) => group.name === 'wiki' && group.files === 1)).toBe(true);
    expect(report.groups.find((group) => group.name === 'tls')?.protected).toBe(true);
    expect(report.orphanBlobs.count).toBe(1);

    const plan = planRetention('wiki', { olderThanDays: 30, root });
    expect(plan.files).toHaveLength(1);
    const prune = await applyRetention('wiki', { olderThanDays: 30, root });
    expect(prune.files).toHaveLength(1);
    expect(planRetention('wiki', { olderThanDays: 30, root }).files).toHaveLength(0);
    const audit = await (await getDb()).get<{ count: number }>('SELECT COUNT(*) AS count FROM storage_prunes');
    expect(audit?.count).toBe(1);
  });

  test('compact refuses when a run is active', async () => {
    const db = await getDb();
    await db.run('INSERT INTO session_stream_state (session_id, status) VALUES (?, ?)', ['s-active', 'streaming']);
    expect(await compactDatabase()).toMatchObject({ ok: false });
    await db.run('UPDATE session_stream_state SET status = ?', ['idle']);
    expect(await compactDatabase()).toMatchObject({ ok: true });
  });
});
