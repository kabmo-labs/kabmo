/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Whether an account may open one chat.
 *
 * A chat has no folder foreign key in omp's store: it is filed by the project
 * root its cwd resolves to. Access therefore resolves the same way the sidebar
 * does — project root matches an accessible folder — and falls back to the ACP
 * row's own `account_id` when the row carries one.
 *
 * `unknown` is a deliberate third answer. Static session routes and ids a scan
 * has not seen yet must reach their handler, which owns the 404; refusing them
 * here would turn a mistaken URL into a permission error and hide the real one.
 */

import { getDb } from '@kabmo-labs/kabmo-db/lifecycle';
import { projectPathKey } from '@kabmo-labs/kabmo-omp/paths';
import { loadOmpSidebarData } from '@kabmo-labs/kabmo-omp/session-reader';
import { accessibleFolderRows, folderAccess } from '@/server/lib/workspace/access.server';

export type SessionAccess = 'allowed' | 'denied' | 'unknown';

export async function sessionAccess(accountId: string, sessionId: string): Promise<SessionAccess> {
  const db = await getDb();
  const mock = await db.get<{ folder_id: number }>('SELECT folder_id FROM sessions WHERE id = ?', [sessionId]);
  if (mock) {
    return (await folderAccess(db, accountId, mock.folder_id)) ? 'allowed' : 'denied';
  }

  const acp = await db.get<{ account_id: string; cwd: string }>(
    'SELECT account_id, cwd FROM harness_sessions WHERE session_id = ?',
    [sessionId],
  );
  const rows = await accessibleFolderRows(db, accountId);
  const rootKeys = new Set(
    rows
      .map((row) => row.project_path)
      .filter((value): value is string => typeof value === 'string' && value.length > 0)
      .map((value) => projectPathKey(value)),
  );

  if (acp) {
    if (acp.account_id && acp.account_id === accountId) return 'allowed';
    return acp.cwd && rootKeys.has(projectPathKey(acp.cwd)) ? 'allowed' : 'denied';
  }

  const data = await loadOmpSidebarData();
  const session = data.sessions.find((entry) => entry.id === sessionId);
  if (!session) return 'unknown';
  const root = session.projectRoot || session.cwd;
  return root && rootKeys.has(projectPathKey(root)) ? 'allowed' : 'denied';
}
