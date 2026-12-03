/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The client-owned UI state blob, under one route for two keyspaces.
 *
 * A real chat stores in `session_ui_state`; a folder's workspace session
 * (`workspace-<folderId>`) stores the same shape in `workspace_ui_state`, so
 * the client keeps one store and one debounce, and a folder's panel state can
 * never be mistaken for a session's by delete, archive or the sidebar scan.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { ActionFunctionArgs, LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { methodNotAllowed } from '@/server/lib/route-adapter';
import { getDb } from '@/server/db.server';
import { isWorkspaceSessionId } from '@/shared/lib/workspace/workspace-session';

/**
 * GET /api/sessions/:sessionId/state — load the persisted UI-state blob, by
 * session id or by the synthetic workspace id.
 */
export async function getSessionState({ params }: LoaderFunctionArgs) {
  const sessionId = params.sessionId;
  if (!sessionId) {
    return json({ error: 'Missing session id' }, { status: 400 });
  }

  const db = await getDb();
  const workspace = isWorkspaceSessionId(sessionId);
  const row = await db.get(
    workspace
      ? 'SELECT state FROM workspace_ui_state WHERE workspace_id = ?'
      : 'SELECT state FROM session_ui_state WHERE session_id = ?',
    [sessionId],
  );

  let state: Record<string, unknown> = {};
  if (row && typeof row.state === 'string' && row.state) {
    try {
      const parsed = JSON.parse(row.state);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        state = parsed as Record<string, unknown>;
      }
    } catch {
      // Corrupt blob — treat as empty state so the session still opens.
    }
  }

  return json({ sessionId, state });
}

/**
 * POST /api/sessions/:sessionId/state — persist the per-session UI state
 * blob. The body is `{ state: <arbitrary JSON object> }`; the client sends
 * its full state map so the endpoint stays a dumb key/value store.
 */
export async function putSessionState({ request, params }: ActionFunctionArgs) {
  if (request.method !== 'POST') {
    return methodNotAllowed({ request, params });
  }

  const sessionId = params.sessionId;
  if (!sessionId) {
    return json({ error: 'Missing session id' }, { status: 400 });
  }

  const body = (await request.json()) as { state?: unknown };
  if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.state !== 'object' || body.state === null || Array.isArray(body.state)) {
    return json({ error: 'Invalid body: expected { state: object }' }, { status: 400 });
  }

  const db = await getDb();
  await db.run(
    isWorkspaceSessionId(sessionId)
      ? `INSERT OR REPLACE INTO workspace_ui_state (workspace_id, state, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)`
      : `INSERT OR REPLACE INTO session_ui_state (session_id, state, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)`,
    [sessionId, JSON.stringify(body.state)],
  );

  return json({ success: true, sessionId });
}
