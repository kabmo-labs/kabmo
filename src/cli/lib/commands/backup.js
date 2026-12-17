// `kabmo backup [file]` — write a portable backup archive.
//
// The archive is created from the live database with `VACUUM INTO`, never by
// copying the SQLite file beside its WAL. Secrets are excluded unless asked.

import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ok, log, warn } from '@/cli/lib/output.js';
import { createBackupArchive } from '@/server/lib/backup/backup.server';

export async function run(options) {
  const args = options.args ?? [];
  const target = resolve(args[0] ?? `kabmo-backup-${new Date().toISOString().slice(0, 10)}.tar.gz`);
  const archive = await createBackupArchive({
    includeChangeJournal: options.changes === true,
    includePluginData: options['plugin-data'] === true,
    includeSecrets: options.secrets === true,
  });
  await writeFile(target, archive);
  ok(`Backup written: ${target} (${(archive.byteLength / (1024 * 1024)).toFixed(2)} MB)`);
  if (options.secrets === true) warn('This archive includes auth, TLS and pairing secrets. Store it accordingly.');
  log('Restore with: kabmo restore <file> --into <data dir>');
}
