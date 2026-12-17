/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import { authenticatedAccount, isAuthEnabled } from '@/server/lib/auth/guard';
import { createBackupArchive, inspectBackupArchive } from '@/server/lib/backup/backup.server';

const download: HandlerBinding = {
  method: 'GET',
  path: '/api/backup',
  handler: async ({ request }) => {
    if (isAuthEnabled() && !authenticatedAccount(request)) return json({ error: 'Sign in to create a backup.' }, { status: 401 });
    const url = new URL(request.url);
    const archive = await createBackupArchive({
      includeChangeJournal: url.searchParams.get('changes') === '1',
      includePluginData: url.searchParams.get('pluginData') === '1',
      includeSecrets: url.searchParams.get('secrets') === '1',
    });
    const name = `kabmo-backup-${new Date().toISOString().slice(0, 10)}.tar.gz`;
    return new Response(archive as BodyInit, {
      headers: {
        'Content-Type': 'application/gzip',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Cache-Control': 'no-store',
      },
    });
  },
};

const inspect: HandlerBinding = {
  method: 'POST',
  path: '/api/backup/inspect',
  handler: async ({ request }) => {
    if (isAuthEnabled() && !authenticatedAccount(request)) return json({ error: 'Sign in to inspect a backup.' }, { status: 401 });
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.byteLength === 0) return json({ error: 'Upload a .tar.gz backup file.' }, { status: 400 });
    if (bytes.byteLength > 512 * 1024 * 1024) return json({ error: 'The backup file is larger than 512 MB.' }, { status: 413 });
    const result = inspectBackupArchive(bytes);
    if (!result.ok) return json({ error: result.error }, { status: 400 });
    return json({
      manifest: result.manifest,
      restoreNote: 'Restore replaces the data directory and must run with the server stopped: kabmo restore <file> --into <data dir>',
    });
  },
};

export const backupBindings: HandlerBinding[] = [download, inspect];
