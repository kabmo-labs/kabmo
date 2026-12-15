/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json, type LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';
import { getDefaultFsRoot, resolveRoot } from '@kabmo-labs/kabmo-workspace/root/root';
import fs from 'fs';
import path from 'path';

/** Hard cap on emitted files so a huge tree cannot stall the request. */
const MAX_FILES = 3000;

/**
 * Directory names the RECURSIVE walk does not descend into.
 *
 * This is a budget guard, not the Files panel's noise table (there is none any
 * more — `lib/fs/listing.ts` lists every entry). `/api/fs/list` returns a flat
 * file index capped at `MAX_FILES` for the composer's `@` picker, and
 * descending into a dependency tree spends that whole budget inside
 * `node_modules` — leaving the picker with no project file in it. The tree
 * panel is unaffected: it lists lazily, one directory per request, so a folder
 * is only walked when someone expands it.
 */
const SKIP_DIRS: Record<string, true> = {
  node_modules: true,
  '.git': true,
  dist: true,
  build: true,
  '.next': true,
  '.cache': true,
  coverage: true,
};

interface ListFileEntry {
  name: string;
  path: string;
}

/**
 * Recursively collect files under `dir`, emitting each as a workspace-relative
 * path from `baseDir`. Hidden entries, skip-listed dirs, and symlinks (which
 * could cycle) are ignored; unreadable directories are skipped silently.
 */
async function walk(dir: string, baseDir: string, out: ListFileEntry[]): Promise<void> {
  if (out.length >= MAX_FILES) return;

  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (out.length >= MAX_FILES) return;

    if (entry.name.startsWith('.')) continue;

    if (entry.isDirectory()) {
      if (SKIP_DIRS[entry.name]) continue;
      await walk(path.join(dir, entry.name), baseDir, out);
      continue;
    }

    // Emit only regular files: symlinks (to files or dirs) are skipped so a
    // directory symlink cannot introduce a cycle.
    if (!entry.isFile()) continue;

    const rel = path.relative(baseDir, path.join(dir, entry.name)).split(path.sep).join('/');
    out.push({ name: entry.name, path: rel });
  }
}

export async function listFiles({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const mock = isMockMode();
  const baseDir = await resolveRoot(url.searchParams.get('root'), await getDefaultFsRoot(mock));

  try {
    const files: ListFileEntry[] = [];
    await walk(baseDir, baseDir, files);
    files.sort((a, b) => a.path.localeCompare(b.path));
    return json({ files, root: baseDir, truncated: files.length >= MAX_FILES });
  } catch (error) {
    console.error(error);
    return json({ error: 'Failed to list files' }, { status: 500 });
  }
}
