/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one account-scoped resource check that belongs in the gate rather than a
 * handler: chat ids. Folder routes check their own row, and the session list is
 * filtered in its producer.
 */

import { sessionAccess } from '@/server/lib/workspace/session-access.server';

/** Session routes whose next segment is a verb, not an id. */
const STATIC_SESSION_ROUTES: Record<string, true> = {
  list: true,
  search: true,
  spawn: true,
  'batch-delete': true,
  'batch-archive': true,
  'last-opened': true,
};

export async function workspaceGate(pathname: string, accountId: string): Promise<Response | undefined> {
  const match = /^\/api\/sessions\/([^/]+)(?:\/|$)/.exec(pathname);
  if (!match) return undefined;
  const sessionId = decodeURIComponent(match[1]);
  if (STATIC_SESSION_ROUTES[sessionId]) return undefined;
  const access = await sessionAccess(accountId, sessionId);
  if (access !== 'denied') return undefined;
  return new Response(
    JSON.stringify({ error: 'That chat is not in a workspace this account can use', code: 'workspace_forbidden' }),
    { status: 403, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } },
  );
}
