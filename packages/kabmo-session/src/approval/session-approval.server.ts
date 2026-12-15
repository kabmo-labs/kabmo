/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Approve all for this session" is a standing decision about EVERY call a
 * harness asks about, not a per-call grant. It belongs to the chat the operator
 * was looking at, because both transports can lose their child: omp respawns
 * after an idle reclaim or a model change, and every ACP agent is reclaimed when
 * its turn goes quiet. Keeping the flag in memory made the operator click the
 * same button again after each of those, which is the repetition this exists to
 * remove.
 *
 * Its own table rather than `session_ui_state`: that blob belongs to the client
 * and the session route REPLACES it wholesale, so a server-side write there
 * would be erased by the next layout save.
 */

import { getDb } from '@kabmo-labs/kabmo-db/lifecycle';
import type { DbClient } from '@kabmo-labs/kabmo-db/client';

const APPROVAL_STATE_SQL = `
  CREATE TABLE IF NOT EXISTS session_approval_state (
    session_id TEXT PRIMARY KEY,
    approve_all INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
`;

/** Create the table on boot; the transports touch it lazily. */
export async function ensureSessionApprovalSchema(db: DbClient): Promise<void> {
  await db.exec(APPROVAL_STATE_SQL);
}

/** Whether this chat auto-approves every permission request. */
export async function loadSessionApproveAll(sessionId: string): Promise<boolean> {
  if (!sessionId) return false;
  try {
    const db = await getDb();
    const row = await db.get<{ approve_all: number }>(
      'SELECT approve_all FROM session_approval_state WHERE session_id = ?',
      [sessionId],
    );
    return row?.approve_all === 1;
  } catch {
    // no-excuse-ok: catch — an unreadable table must not refuse a spawn. The
    // safe direction is asking again, not auto-approving on a failed read.
    return false;
  }
}

/**
 * Remember the operator's "approve all" for this chat.
 *
 * Throws on a failed write: the live child already auto-approves from its own
 * memory, so the caller can report that the choice will not survive a respawn
 * instead of silently asking again later.
 */
export async function saveSessionApproveAll(sessionId: string): Promise<void> {
  if (!sessionId) return;
  const db = await getDb();
  await db.run(
    `INSERT INTO session_approval_state (session_id, approve_all, updated_at) VALUES (?, 1, ?)
     ON CONFLICT(session_id) DO UPDATE SET approve_all = 1, updated_at = excluded.updated_at`,
    [sessionId, Date.now()],
  );
}
