/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * POST /api/folders/batch-delete — unregister several workspaces in one request.
 *
 * Same semantics as `POST /api/folders/:folderId/delete`, which is what the
 * workspace's own `⋯` menu performs: the sidebar registration goes, and a bound
 * folder is tombstoned so the omp-project sync cannot re-add it on the next
 * boot. Transcript files are NOT touched — removing a workspace has never meant
 * removing the sessions on disk, and the sessions are separately selectable in
 * the sidebar's session mode when that IS what the user wants.
 *
 * One request rather than N because a batch delete is one user action, and the
 * confirmation dialog should report one summary instead of N answers.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { methodNotAllowed, parseJsonBody } from '@/server/lib/route-adapter';
import { getDb } from '@/server/db.server';
import { deleteWorkspaceFolder } from '@/shared/lib/workspace/project-settings';
import { syncDiscoveryRootsWatch } from '@/server/lib/omp/config/roots-watch.server';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { WORKSPACE_BATCH_LIMIT } from '@/shared/lib/sessions/batch-limits';
import { authenticatedAccount } from '@/server/lib/auth/guard';
import { ownedFolderRow } from '@/server/lib/workspace/access.server';

export async function batchDeleteFolders({ request }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return methodNotAllowed({ request, params: {} });
  }

  const parsed = await parseJsonBody<{ ids?: unknown }>(request);
  if (!parsed.ok) return json({ error: 'Invalid JSON body' }, { status: 400 });

  const raw = parsed.body.ids;
  if (!Array.isArray(raw) || raw.some((id) => typeof id !== 'string' || id.length === 0)) {
    return json({ error: 'ids must be an array of workspace ids' }, { status: 400 });
  }
  const ids = [...new Set(raw as string[])];
  if (ids.length === 0) return json({ error: 'No workspaces selected' }, { status: 400 });
  if (ids.length > WORKSPACE_BATCH_LIMIT) {
    return json({ error: `At most ${WORKSPACE_BATCH_LIMIT} workspaces can be deleted at once.` }, { status: 400 });
  }

  const db = await getDb();
  const accountId = authenticatedAccount(request)?.id ?? 'root';
  const removed: string[] = [];
  const refused: { id: string; error: string; code?: string }[] = [];

  for (const id of ids) {
    const exists = await db.get('SELECT id FROM workspace_folders WHERE id = ?', [id]);
    if (!exists) {
      refused.push({ id, error: 'Workspace not found', code: 'not_found' });
      continue;
    }
    if (!(await ownedFolderRow(db, accountId, id))) {
      refused.push({ id, error: 'Only the owner can delete this workspace', code: 'forbidden' });
      continue;
    }
    // `deleteWorkspaceFolder` answers false for an id that is not a folder, and
    // takes the id as a bound parameter — there is no path built from it here.
    const deleted = await deleteWorkspaceFolder(db, id);
    if (deleted) removed.push(id);
    else refused.push({ id, error: 'Workspace not found', code: 'not_found' });
  }

  // One watcher reconcile and one republish for the whole batch: the removed
  // folders' `.omp` roots leave scope together, and the sidebar re-reads once.
  if (removed.length > 0) {
    void syncDiscoveryRootsWatch();
    emitRealtimeSignal('sidebar-structure');
  }

  return json({ success: refused.length === 0, removed, refused });
}
