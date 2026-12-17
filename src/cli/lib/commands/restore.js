// `kabmo restore <file> [--into <dir>] [--force]` — restore a backup offline.
//
// Stop the server before restoring: the target database is the file the server
// opens, and a running instance would keep its own handle to the replaced file.

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fail, ok } from '@/cli/lib/output.js';
import { restoreBackupArchive } from '@/server/lib/backup/backup.server';

export async function run(options) {
  const args = options.args ?? [];
  const source = args[0];
  if (!source) fail('Usage: kabmo restore <file> [--into <data dir>] [--force]');
  let archive;
  try {
    archive = new Uint8Array(await readFile(resolve(source)));
  } catch (cause) {
    fail(`Could not read ${source}: ${cause.message}`);
  }
  const result = await restoreBackupArchive(archive, {
    targetDir: typeof options.into === 'string' ? resolve(options.into) : undefined,
    force: options.force === true,
    only: options.database === true ? 'database' : 'all',
  });
  if (!result.ok) fail(result.error);
  ok(`Restored ${result.files} files into ${result.target}. Start Kabmo again to use them.`);
}
