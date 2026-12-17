/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';
import { createTar, parseTar } from '@/server/lib/backup/tar';
import { createBackupArchive, inspectBackupArchive, restoreBackupArchive, verifyBackupArchive } from '@/server/lib/backup/backup.server';

let root: string;
let dataDir: string;

beforeEach(async () => {
  await isolateDb();
  root = mkdtempSync(join(tmpdir(), 'kabmo-backup-'));
  dataDir = join(root, 'data');
  mkdirSync(dataDir, { recursive: true });
  Bun.env.KABMO_DATA_DIR = dataDir;
  await getDb();
});

afterEach(async () => {
  delete Bun.env.KABMO_DATA_DIR;
  await releaseDb();
  removeDir(root);
});

describe('tar codec', () => {
  test('round-trips files and rejects traversal', () => {
    const tar = createTar([{ path: 'a/b.txt', data: new TextEncoder().encode('hello') }]);
    expect(new TextDecoder().decode(parseTar(tar)[0]?.data)).toBe('hello');
    expect(() => createTar([{ path: '../escape', data: new Uint8Array() }])).toThrow('unsafe path');
    expect(parseTar(createTar([{ path: 'ok.txt', data: new Uint8Array(3) }]))).toHaveLength(1);
  });
});

describe('backup archive', () => {
  test('creates a verified archive and restores it into a fresh directory', async () => {
    writeFileSync(join(dataDir, 'wiki-marker.txt'), 'kept');
    mkdirSync(join(dataDir, 'wiki'), { recursive: true });
    writeFileSync(join(dataDir, 'wiki', 'page.md'), 'hello wiki');
    const archive = await createBackupArchive({ includeChangeJournal: true, includePluginData: false });
    expect(verifyBackupArchive(archive).ok).toBe(true);
    const inspected = inspectBackupArchive(archive);
    expect(inspected.ok).toBe(true);
    if (!inspected.ok) return;
    expect(inspected.manifest.formatVersion).toBe(1);
    expect(inspected.manifest.includes.secrets).toBe(false);

    const target = join(root, 'restored');
    const restored = await restoreBackupArchive(archive, { targetDir: target });
    expect(restored.ok).toBe(true);
    expect(existsSync(join(target, 'db', 'kabmo.sqlite'))).toBe(true);
    expect(existsSync(join(target, 'db.sqlite'))).toBe(true);
    const entries = parseTar(new Uint8Array(gunzipSync(archive))).map((entry) => entry.path);
    expect(entries).toContain('manifest.json');
    expect(entries).toContain('db/kabmo.sqlite');
  });

  test('excludes secrets by default and includes them on request', async () => {
    writeFileSync(join(dataDir, 'auth.json'), '{"secret":true}');
    const plain = await createBackupArchive({});
    const plainEntries = parseTar(new Uint8Array(gunzipSync(plain))).map((entry) => entry.path);
    expect(plainEntries).not.toContain('auth.json');
    const withSecrets = await createBackupArchive({ includeSecrets: true });
    const secretEntries = parseTar(new Uint8Array(gunzipSync(withSecrets))).map((entry) => entry.path);
    expect(secretEntries).toContain('auth.json');
  });

  test('refuses a non-empty target without force and a corrupted archive', async () => {
    const archive = await createBackupArchive({});
    const target = join(root, 'occupied');
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, 'existing.txt'), 'x');
    const refused = await restoreBackupArchive(archive, { targetDir: target });
    expect(refused).toMatchObject({ ok: false });
    if (!refused.ok) expect(refused.error).toContain('not empty');

    const corrupted = archive.slice();
    corrupted[Math.floor(corrupted.length / 2)] = (corrupted[Math.floor(corrupted.length / 2)] ?? 0) ^ 0xff;
    expect(verifyBackupArchive(corrupted).ok).toBe(false);
  });
});
