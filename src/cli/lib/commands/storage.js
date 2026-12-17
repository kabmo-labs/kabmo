// `kabmo storage` — disk report and guarded retention for the data directory.
//
// Runs against the database directly, so it works with the server stopped and
// shares the exact report/retention code the Settings page uses.

import { log, ok, warn } from '@/cli/lib/output.js';
import {
  RETENTION_STORES,
  applyRetention,
  buildStorageReport,
  planRetention,
} from '@/server/lib/storage/storage.server';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function run(options) {
  const args = options.args ?? [];
  if (args[0] === 'prune') {
    const store = options.store ?? args[1] ?? 'change-blobs-orphan';
    if (!RETENTION_STORES.includes(store)) {
      warn(`Unknown store "${store}". Use one of: ${RETENTION_STORES.join(', ')}.`);
      return;
    }
    const olderThanDays = typeof options['older-than'] === 'number' ? options['older-than'] : undefined;
    if (options.apply === true) {
      const result = await applyRetention(store, { olderThanDays });
      ok(`Pruned ${result.files.length} files (${formatBytes(result.bytes)}) from ${store}.`);
    } else {
      const plan = planRetention(store, { olderThanDays });
      log(`Dry run: ${plan.files.length} files (${formatBytes(plan.bytes)}) would be removed from ${store}.`);
      log('Pass --apply to delete them.');
    }
    return;
  }
  const report = await buildStorageReport();
  log(`Data directory: ${report.dataDir}`);
  log(`Database: ${formatBytes(report.dbBytes)} (+ WAL ${formatBytes(report.walBytes)})`);
  log(`Orphan blobs: ${report.orphanBlobs.count} (${formatBytes(report.orphanBlobs.bytes)})`);
  for (const group of report.groups) {
    log(`  ${group.name}: ${formatBytes(group.bytes)} (${group.files} files)${group.protected ? ' [protected]' : ''}`);
  }
}
