/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Disk inventory, orphan change-blob detection, and guarded retention.
 *
 * Every walk uses lstat so a symlink is never followed out of the data
 * directory. Protected stores (auth, TLS, secrets, plugin data) are never
 * retention candidates; only regenerable caches and unreferenced journal
 * blobs are.
 */
import { lstatSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { getDataDir } from '@kabmo-labs/kabmo-paths/paths';
import { getDatabasePath } from '@kabmo-labs/kabmo-db/lifecycle';
import { getDb } from '@/server/db.server';
import { changesRoot } from '@/server/lib/changes/paths.server';

export interface StorageGroup {
  name: string;
  bytes: number;
  files: number;
  protected?: boolean;
}

export interface StorageReport {
  dataDir: string;
  dbBytes: number;
  walBytes: number;
  groups: StorageGroup[];
  orphanBlobs: { count: number; bytes: number };
  topSessions: Array<{ session: string; bytes: number }>;
  prunes: Array<{ id: number; store: string; removedCount: number; removedBytes: number; createdAt: number }>;
  scannedAt: number;
}

function directorySize(dir: string, limit = 50000): { bytes: number; files: number } {
  let bytes = 0;
  let files = 0;
  const stack = [dir];
  while (stack.length > 0 && files < limit) {
    const current = stack.pop() as string;
    let entries: string[];
    try {
      entries = readdirSync(current);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (files >= limit) break;
      const full = path.join(current, entry);
      let stat: ReturnType<typeof lstatSync>;
      try {
        stat = lstatSync(full);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) stack.push(full);
      else if (stat.isFile()) {
        files += 1;
        bytes += stat.size;
      }
    }
  }
  return { bytes, files };
}

function safeStatBytes(file: string): number {
  try {
    return statSync(file).size;
  } catch {
    return 0;
  }
}

/** Parse a journal and return every blob key it still references, or null when unreadable. */
function referencedBlobs(journalFile: string): Set<string> | null {
  let text: string;
  try {
    text = readFileSync(journalFile, 'utf8');
  } catch {
    return null;
  }
  const keys = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let record: unknown;
    try {
      record = JSON.parse(line);
    } catch {
      // A torn line means the reference list is not provably complete.
      return null;
    }
    if (!record || typeof record !== 'object') continue;
    const entry = record as Record<string, unknown>;
    for (const field of ['before', 'after']) {
      const value = entry[field];
      if (typeof value === 'string' && value) keys.add(value);
    }
  }
  return keys;
}

/** Unreferenced change-journal blobs across all sessions. */
export function findOrphanBlobs(): { files: string[]; bytes: number } {
  const root = changesRoot();
  const files: string[] = [];
  let bytes = 0;
  let sessions: string[];
  try {
    sessions = readdirSync(root);
  } catch {
    return { files, bytes };
  }
  for (const session of sessions) {
    const dir = path.join(root, session);
    let stat: ReturnType<typeof lstatSync>;
    try {
      stat = lstatSync(dir);
    } catch {
      continue;
    }
    if (!stat.isDirectory() || stat.isSymbolicLink()) continue;
    const referenced = referencedBlobs(path.join(dir, 'changes.jsonl'));
    if (referenced === null) continue;
    const blobs = path.join(dir, 'blobs');
    let names: string[];
    try {
      names = readdirSync(blobs);
    } catch {
      continue;
    }
    for (const name of names) {
      if (referenced.has(name)) continue;
      const full = path.join(blobs, name);
      try {
        const blobStat = lstatSync(full);
        if (!blobStat.isFile() || blobStat.isSymbolicLink()) continue;
        files.push(full);
        bytes += blobStat.size;
      } catch {
        // Gone between listing and stat.
      }
    }
  }
  return { files, bytes };
}

const GROUPS: Array<{ name: string; dir: string; protected?: boolean }> = [
  { name: 'changes', dir: 'changes' },
  { name: 'wiki', dir: 'wiki' },
  { name: 'marketplace', dir: 'marketplace' },
  { name: 'plugin-data', dir: 'kanban', protected: true },
  { name: 'tts-models', dir: 'tts-models', protected: true },
  { name: 'tls', dir: 'tls', protected: true },
  { name: 'run', dir: 'run', protected: true },
];

/** Bounded disk report for the data dir and the live database. */
export async function buildStorageReport(): Promise<StorageReport> {
  const dataDir = getDataDir();
  const dbPath = await getDatabasePath();
  const groups: StorageGroup[] = [];
  for (const entry of GROUPS) {
    const full = path.join(dataDir, entry.dir);
    const size = directorySize(full);
    groups.push({
      name: entry.name,
      bytes: size.bytes,
      files: size.files,
      ...(entry.protected ? { protected: true } : {}),
    });
  }
  const topSessions: Array<{ session: string; bytes: number }> = [];
  try {
    for (const session of readdirSync(path.join(dataDir, 'changes'))) {
      const size = directorySize(path.join(dataDir, 'changes', session));
      topSessions.push({ session, bytes: size.bytes });
    }
  } catch {
    // No change journal yet.
  }
  topSessions.sort((a, b) => b.bytes - a.bytes);
  const db = await getDb();
  let prunes: StorageReport['prunes'] = [];
  try {
    const rows = (await db.all(
      'SELECT id, store, removed_count, removed_bytes, created_at FROM storage_prunes ORDER BY id DESC LIMIT 20',
    )) as Array<{ id: number; store: string; removed_count: number; removed_bytes: number; created_at: number }>;
    prunes = rows.map((row) => ({
      id: row.id,
      store: row.store,
      removedCount: row.removed_count,
      removedBytes: row.removed_bytes,
      createdAt: row.created_at,
    }));
  } catch {
    prunes = [];
  }
  const orphans = findOrphanBlobs();
  return {
    dataDir,
    dbBytes: safeStatBytes(dbPath),
    walBytes: safeStatBytes(`${dbPath}-wal`),
    groups,
    orphanBlobs: { count: orphans.files.length, bytes: orphans.bytes },
    topSessions: topSessions.slice(0, 10),
    prunes,
    scannedAt: Date.now(),
  };
}

export type RetentionStore = 'change-blobs-orphan' | 'wiki' | 'marketplace';
export const RETENTION_STORES: readonly RetentionStore[] = ['change-blobs-orphan', 'wiki', 'marketplace'];

export interface RetentionPlan {
  store: RetentionStore;
  files: string[];
  bytes: number;
}

function oldFiles(dir: string, cutoffMs: number): { files: string[]; bytes: number } {
  const files: string[] = [];
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    let entries: string[];
    try {
      entries = readdirSync(current);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry);
      let stat: ReturnType<typeof lstatSync>;
      try {
        stat = lstatSync(full);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) stack.push(full);
      else if (stat.isFile() && stat.mtimeMs < cutoffMs) {
        files.push(full);
        bytes += stat.size;
      }
    }
  }
  return { files, bytes };
}

/** Build a prune plan; pure read, never mutates. */
export function planRetention(store: RetentionStore, options: { olderThanDays?: number; root?: string } = {}): RetentionPlan {
  const dataDir = options.root ?? getDataDir();
  if (store === 'change-blobs-orphan') {
    const orphans = findOrphanBlobs();
    return { store, files: orphans.files, bytes: orphans.bytes };
  }
  const days = Number.isFinite(options.olderThanDays) && (options.olderThanDays ?? 0) > 0 ? options.olderThanDays as number : 30;
  const dir = path.join(dataDir, store === 'wiki' ? 'wiki' : 'marketplace');
  const found = oldFiles(dir, Date.now() - days * 24 * 60 * 60 * 1000);
  return { store, files: found.files, bytes: found.bytes };
}

/** Apply a retention plan, deleting only regular files under the data dir, and audit the result. */
export async function applyRetention(store: RetentionStore, options: { olderThanDays?: number; root?: string } = {}): Promise<RetentionPlan> {
  const dataDir = path.resolve(options.root ?? getDataDir());
  const plan = planRetention(store, { ...options, root: dataDir });
  let removedBytes = 0;
  let removedCount = 0;
  for (const file of plan.files) {
    const resolved = path.resolve(file);
    if (!resolved.startsWith(`${dataDir}${path.sep}`) && !resolved.startsWith(path.resolve(changesRoot()) + path.sep)) continue;
    try {
      const stat = lstatSync(resolved);
      if (!stat.isFile() || stat.isSymbolicLink()) continue;
      await rm(resolved);
      removedCount += 1;
      removedBytes += stat.size;
    } catch {
      // Skipped file is reported through the counts, not a failed prune.
    }
  }
  try {
    const db = await getDb();
    await db.run(
      'INSERT INTO storage_prunes (store, removed_count, removed_bytes, detail, created_at) VALUES (?, ?, ?, ?, ?)',
      [store, removedCount, removedBytes, JSON.stringify({ olderThanDays: options.olderThanDays ?? null }), Date.now()],
    );
  } catch {
    // Audit is best-effort; the prune result is still returned.
  }
  return { store, files: plan.files.slice(0, removedCount), bytes: removedBytes };
}

/** Checkpoint WAL and compact the database when no run is active. */
export async function compactDatabase(): Promise<{ ok: true; before: number; after: number } | { ok: false; error: string }> {
  const db = await getDb();
  try {
    const active = await db.get<{ count: number }>(
      "SELECT COUNT(*) AS count FROM session_stream_state WHERE status NOT IN ('idle', 'finished', 'error', 'abort')",
    );
    if ((active?.count ?? 0) > 0) {
      return { ok: false, error: 'A run is active; compaction is refused until all sessions are idle.' };
    }
  } catch {
    // Older database without the table: proceed cautiously.
  }
  const dbPath = await getDatabasePath();
  const before = safeStatBytes(dbPath);
  await db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  await db.exec('VACUUM');
  return { ok: true, before, after: safeStatBytes(dbPath) };
}
