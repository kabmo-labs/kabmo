/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Backup archive creation, inspection and restore.
 *
 * The SQLite snapshot is taken with `VACUUM INTO`, never by copying the live
 * database beside its WAL. Secrets are excluded by default: auth/session keys,
 * dictation/TTS keys, pairing identity and TLS material stay out unless asked, and
 * token tables are redacted from the snapshot. Restore validates every path and
 * checksum before writing and refuses a non-empty target without `force`.
 */
import { Database } from 'bun:sqlite';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDataDir } from '@kabmo-labs/kabmo-paths/paths';
import { getDb } from '@/server/db.server';
import { createTar, parseTar, type TarFile } from '@/server/lib/backup/tar';
import { readFileSync } from 'node:fs';
import packageJson from '@/../package.json';

export const BACKUP_FORMAT = 1;

export interface BackupManifest {
  formatVersion: number;
  kabmoVersion: string;
  createdAt: string;
  sourceHost: string;
  includes: {
    database: true;
    changeJournal: boolean;
    pluginData: boolean;
    secrets: boolean;
  };
  files: Record<string, string>;
}

export interface BackupOptions {
  includeChangeJournal?: boolean;
  includePluginData?: boolean;
  includeSecrets?: boolean;
}

const REDACTED_TABLES = ['api_tokens', 'webhook_subscriptions', 'push_subscriptions', 'session_agent_tokens', 'connect_devices'];

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function snapshotDatabase(target: string, redact: boolean): Promise<void> {
  return (async () => {
    const db = await getDb();
    await db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    if (!redact) return;
    const copy = new Database(target);
    try {
      for (const table of REDACTED_TABLES) {
        try {
          copy.run(`DELETE FROM ${table}`);
        } catch {
          // Table does not exist in this build.
        }
      }
    } finally {
      copy.close();
    }
  })();
}

function collectFiles(root: string, relativeDir: string, out: TarFile[]): void {
  const full = path.join(root, relativeDir);
  if (!existsSync(full)) return;
  if (statSync(full).isFile()) {
    out.push({ path: relativeDir, data: readFileSync(full) });
    return;
  }
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const current = path.join(dir, entry);
      const stat = statSync(current);
      if (stat.isSymbolicLink()) continue;
      if (stat.isDirectory()) walk(current);
      else if (stat.isFile()) {
        const rel = path.relative(root, current).split(path.sep).join('/');
        out.push({ path: rel, data: readFileSync(current) });
      }
    }
  };
  walk(full);
}

/** Build a `.tar.gz` backup; pure archive bytes, no temp files left behind. */
export async function createBackupArchive(options: BackupOptions = {}): Promise<Uint8Array> {
  const dataDir = getDataDir();
  const tempFile = path.join(dataDir, `.backup-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`);
  mkdirSync(dataDir, { recursive: true });
  const files: TarFile[] = [];
  try {
    await snapshotDatabase(tempFile, !options.includeSecrets);
    files.push({ path: 'db/kabmo.sqlite', data: readFileSync(tempFile) });
  } finally {
    await rm(tempFile, { force: true }).catch(() => {});
  }
  const includes = {
    database: true as const,
    changeJournal: options.includeChangeJournal === true,
    pluginData: options.includePluginData === true,
    secrets: options.includeSecrets === true,
  };
  if (includes.changeJournal) collectFiles(dataDir, 'changes', files);
  if (includes.pluginData) collectFiles(dataDir, 'kanban', files);
  if (includes.secrets) {
    for (const rel of ['auth.json', 'dictation.json', 'tts.json', 'connect-identity.json', 'tls']) collectFiles(dataDir, rel, files);
  }
  const checksums: Record<string, string> = {};
  for (const file of files) checksums[file.path] = sha256(file.data);
  const manifest: BackupManifest = {
    formatVersion: BACKUP_FORMAT,
    kabmoVersion: packageJson.version,
    createdAt: new Date().toISOString(),
    sourceHost: process.platform,
    includes,
    files: checksums,
  };
  const manifestBytes = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
  const tar = createTar([{ path: 'manifest.json', data: manifestBytes }, ...files]);
  return new Uint8Array(gzipSync(tar));
}

export interface VerifiedBackup {
  manifest: BackupManifest;
  files: TarFile[];
}

/** Parse and verify an archive without writing anything. */
export function verifyBackupArchive(archive: Uint8Array): { ok: true; value: VerifiedBackup } | { ok: false; error: string } {
  let files: TarFile[];
  try {
    const raw = archive[0] === 0x1f && archive[1] === 0x8b ? new Uint8Array(gunzipSync(archive)) : archive;
    files = parseTar(raw);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'The archive could not be read.' };
  }
  const manifestFile = files.find((file) => file.path === 'manifest.json');
  if (!manifestFile) return { ok: false, error: 'The archive has no manifest.json.' };
  let manifest: BackupManifest;
  try {
    manifest = JSON.parse(new TextDecoder().decode(manifestFile.data)) as BackupManifest;
  } catch {
    return { ok: false, error: 'The archive manifest is not valid JSON.' };
  }
  if (!manifest || manifest.formatVersion !== BACKUP_FORMAT) {
    return { ok: false, error: `Unsupported backup format ${String(manifest?.formatVersion)}; this build reads format ${BACKUP_FORMAT}.` };
  }
  for (const file of files) {
    if (file.path === 'manifest.json') continue;
    const expected = manifest.files?.[file.path];
    if (!expected) return { ok: false, error: `The archive contains ${file.path}, which is not in the manifest.` };
    if (sha256(file.data) !== expected) return { ok: false, error: `Checksum mismatch for ${file.path}.` };
  }
  for (const name of Object.keys(manifest.files ?? {})) {
    if (!files.some((file) => file.path === name)) return { ok: false, error: `The archive is missing ${name}.` };
  }
  return { ok: true, value: { manifest, files } };
}

export interface RestoreOptions {
  targetDir?: string;
  force?: boolean;
  only?: 'database' | 'all';
}

/** Restore a verified archive into a data directory. Refuses a non-empty target without force. */
export async function restoreBackupArchive(archive: Uint8Array, options: RestoreOptions = {}): Promise<{ ok: true; target: string; files: number } | { ok: false; error: string }> {
  const verified = verifyBackupArchive(archive);
  if (!verified.ok) return verified;
  const target = path.resolve(options.targetDir ?? getDataDir());
  let existing: string[] = [];
  try {
    existing = readdirSync(target);
  } catch {
    existing = [];
  }
  if (existing.length > 0 && options.force !== true) {
    return { ok: false, error: `Target ${target} is not empty. Pass --force to replace its contents.` };
  }
  const selected = options.only === 'database'
    ? verified.value.files.filter((file) => file.path === 'db/kabmo.sqlite')
    : verified.value.files;
  for (const file of selected) {
    const resolved = path.resolve(target, file.path);
    if (!resolved.startsWith(`${target}${path.sep}`)) return { ok: false, error: `Unsafe archive path: ${file.path}` };
    await mkdir(path.dirname(resolved), { recursive: true });
    await writeFile(resolved, file.data);
  }
  const databaseFile = verified.value.files.find((file) => file.path === 'db/kabmo.sqlite');
  if (databaseFile && options.targetDir) {
    // The server's live database path is independent of the target directory;
    // an offline restore normally passes --into ~/.kabmo, where Kabmo reads
    // <data>/db.sqlite. Write it beside the data tree too for that layout.
    await mkdir(target, { recursive: true });
    await writeFile(path.join(target, 'db.sqlite'), databaseFile.data);
  }
  return { ok: true, target, files: selected.length };
}

/** Read the manifest from an archive for the UI's inspect step. */
export function inspectBackupArchive(archive: Uint8Array): { ok: true; manifest: BackupManifest } | { ok: false; error: string } {
  const verified = verifyBackupArchive(archive);
  if (!verified.ok) return verified;
  return { ok: true, manifest: verified.value.manifest };
}
