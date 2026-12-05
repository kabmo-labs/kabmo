/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `GET/POST/DELETE /api/folders/:folderId/shares` — collaborator management.
 *
 * Only the owner may change the list. Recipients get the workspace through the
 * sidebar query; no session or file is copied, because both accounts read the
 * same directory.
 */

import { json, NO_STORE_HEADERS } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { methodNotAllowed, parseJsonBody } from '@/server/lib/route-adapter';
import { getDb } from '@/server/db.server';
import { authenticatedAccount } from '@/server/lib/auth/guard';
import { getAccount } from '@kabmo-labs/kabmo-auth/server/accounts';
import { folderShares, ownedFolderRow } from '@/server/lib/workspace/access.server';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';

function forbidden(): Response {
  return json({ error: 'Only the owner can share this workspace' }, { status: 403, headers: NO_STORE_HEADERS });
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const db = await getDb();
  const accountId = authenticatedAccount(request)?.id ?? 'root';
  const folderId = Number(params.folderId);
  if (!Number.isFinite(folderId) || !(await ownedFolderRow(db, accountId, folderId))) return forbidden();
  return json({ shares: await folderShares(db, folderId) }, { headers: NO_STORE_HEADERS });
}

export async function action({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST' && request.method !== 'DELETE') return methodNotAllowed({ request, params });
  const db = await getDb();
  const accountId = authenticatedAccount(request)?.id ?? 'root';
  const folderId = Number(params.folderId);
  if (!Number.isFinite(folderId) || !(await ownedFolderRow(db, accountId, folderId))) return forbidden();

  if (request.method === 'DELETE') {
    const target = params.accountId;
    if (!target) return json({ error: 'accountId is required' }, { status: 400, headers: NO_STORE_HEADERS });
    await db.run('DELETE FROM workspace_folder_shares WHERE folder_id = ? AND account_id = ?', [folderId, target]);
    emitRealtimeSignal('sidebar-structure');
    return json({ success: true, shares: await folderShares(db, folderId) }, { headers: NO_STORE_HEADERS });
  }

  const body = await parseJsonBody<{ accountId?: unknown }>(request);
  const target = body.ok && typeof body.body.accountId === 'string' ? body.body.accountId : '';
  if (!target) return json({ error: 'accountId is required' }, { status: 400, headers: NO_STORE_HEADERS });
  if (target === accountId || !getAccount(target)) {
    return json({ error: 'Choose another account' }, { status: 400, headers: NO_STORE_HEADERS });
  }
  await db.run(
    'INSERT OR IGNORE INTO workspace_folder_shares (folder_id, account_id) VALUES (?, ?)',
    [folderId, target],
  );
  emitRealtimeSignal('sidebar-structure');
  return json({ success: true, shares: await folderShares(db, folderId) }, { headers: NO_STORE_HEADERS });
}
