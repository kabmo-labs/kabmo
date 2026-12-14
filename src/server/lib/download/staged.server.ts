/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One-time byte staging for downloads the page holds rather than the disk.
 *
 * A native shell downloads only an HTTP URL: Android's `DownloadManager`,
 * `WKDownload` and WebKitGTK cannot fetch a `blob:` URL. Editor text and a file
 * read from a live handle exist only in the page, so the page POSTs the bytes
 * here, then hands the shell the returned URL to fetch with its session cookie.
 *
 * Files live under the OS temp directory until the GET consumes them or the
 * TTL expires; a crash leaves only temp files the next stage or boot sweeps.
 */

import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { safeDownloadFileName } from '@/server/lib/http/download-name';

/** How long a staged download stays fetchable when the GET never arrives. */
export const STAGED_DOWNLOAD_TTL_MS = 5 * 60 * 1000;
/** Upper bound on one staged body; covers the editor's 32 MiB ceiling with headroom. */
export const STAGED_DOWNLOAD_MAX_BYTES = 64 * 1024 * 1024;

const STAGE_TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StoredMeta {
  name: string;
  type: string;
  expiresAt: number;
}

export interface StagedDownload {
  token: string;
  name: string;
  type: string;
  size: number;
  filePath: string;
  metaPath: string;
}

export function stagedDownloadDir(): string {
  return join(tmpdir(), 'kabmo-downloads');
}

function paths(token: string): { filePath: string; metaPath: string } {
  const dir = stagedDownloadDir();
  return { filePath: join(dir, token), metaPath: join(dir, `${token}.json`) };
}

export function isStageToken(token: string): boolean {
  return STAGE_TOKEN_PATTERN.test(token);
}

/** Keep a MIME type from turning into a second response header line. */
export function safeContentType(value: string | null | undefined): string {
  const trimmed = (value ?? '').replace(/[\r\n]/g, '').trim();
  return /^[\w.+-]+\/[\w.+-]+(?:\s*;[\x20-\x7e]*)?$/.test(trimmed) ? trimmed : 'application/octet-stream';
}

/** Write one staged body and return the token plus the advertised name. */
export async function writeStagedDownload(
  name: string,
  type: string | null | undefined,
  bytes: Blob,
): Promise<StagedDownload> {
  const dir = stagedDownloadDir();
  await mkdir(dir, { recursive: true });
  await sweepStagedDownloads();

  const token = crypto.randomUUID();
  const { filePath, metaPath } = paths(token);
  const safeName = safeDownloadFileName(name);
  const contentType = safeContentType(type || bytes.type);
  const meta: StoredMeta = {
    name: safeName,
    type: contentType,
    expiresAt: Date.now() + STAGED_DOWNLOAD_TTL_MS,
  };

  await Bun.write(filePath, bytes);
  await Bun.write(metaPath, JSON.stringify(meta));
  return { token, name: safeName, type: contentType, size: bytes.size, filePath, metaPath };
}

/** Read a live staged download, deleting an expired or damaged entry. */
export async function readStagedDownload(token: string): Promise<StagedDownload | null> {
  if (!isStageToken(token)) return null;
  const { filePath, metaPath } = paths(token);
  const metaFile = Bun.file(metaPath);
  if (!(await metaFile.exists())) return null;

  const meta = (await metaFile.json().catch(() => null)) as Partial<StoredMeta> | null;
  const valid =
    meta !== null &&
    typeof meta.name === 'string' &&
    typeof meta.type === 'string' &&
    typeof meta.expiresAt === 'number' &&
    meta.expiresAt > Date.now();
  if (!valid) {
    await removeStagedDownload(token);
    return null;
  }

  const fileStat = await stat(filePath).catch(() => null);
  if (!fileStat || fileStat.isDirectory()) {
    await removeStagedDownload(token);
    return null;
  }

  return {
    token,
    name: safeDownloadFileName(meta.name as string),
    type: safeContentType(meta.type as string),
    size: fileStat.size,
    filePath,
    metaPath,
  };
}

/** Remove both halves of one staged download. Safe to call twice. */
export async function removeStagedDownload(token: string): Promise<void> {
  if (!isStageToken(token)) return;
  const { filePath, metaPath } = paths(token);
  await Promise.all([
    rm(filePath, { force: true }),
    rm(metaPath, { force: true }),
  ]).catch(() => {});
}

/** Drop staged entries past their TTL; also catches orphans from a crashed process. */
export async function sweepStagedDownloads(now = Date.now()): Promise<void> {
  const dir = stagedDownloadDir();
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }

  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry.endsWith('.json')) {
      const token = entry.slice(0, -'.json'.length);
      if (!isStageToken(token)) continue;
      seen.add(token);
      const meta = (await Bun.file(join(dir, entry)).json().catch(() => null)) as Partial<StoredMeta> | null;
      if (!meta || typeof meta.expiresAt !== 'number' || meta.expiresAt <= now) {
        await removeStagedDownload(token);
      }
      continue;
    }
    if (!isStageToken(entry)) continue;
    if (seen.has(entry)) continue;
    const metaExists = await Bun.file(join(dir, `${entry}.json`)).exists();
    if (metaExists) continue;
    const info = await stat(join(dir, entry)).catch(() => null);
    if (!info || info.mtimeMs + STAGED_DOWNLOAD_TTL_MS <= now) {
      await rm(join(dir, entry), { force: true }).catch(() => {});
    }
  }
}
