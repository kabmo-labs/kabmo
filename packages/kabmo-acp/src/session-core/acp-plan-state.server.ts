/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The plan list a live ACP session last published, kept for the panel.
 *
 * A closed chat has no live session to read `planEntries` from, and an ACP chat
 * writes no omp JSONL the Todos panel could fold. Without this row the panel
 * said "the agent never used todos" over a plan the user watched fill in. The
 * write is best-effort — like the goal/usage mirrors — so a failed snapshot
 * never fails the turn; the live panel still answers.
 */

import { getDb } from '@kabmo-labs/kabmo-db/lifecycle';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';

/**
 * The last selected plan entries for a session, or null when none was written.
 *
 * Null and `[]` are different: an agent that CLEARED its list writes an empty
 * snapshot, and falling back to the omp JSONL for `omp-acp` would resurrect
 * the tasks it just removed.
 */
export async function loadAcpPlanEntries(sessionId: string): Promise<unknown[] | null> {
  if (!sessionId) return null;
  try {
    const db = await getDb();
    const row = await db.get<{ entries: string }>(
      'SELECT entries FROM acp_plan_state WHERE session_id = ?',
      [sessionId],
    );
    if (!row) return null;
    const parsed: unknown = JSON.parse(row.entries);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveAcpPlanEntries(sessionId: string, entries: readonly unknown[]): Promise<void> {
  if (!sessionId) return;
  try {
    const db = await getDb();
    await db.run(
      `INSERT INTO acp_plan_state (session_id, entries, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         entries = excluded.entries,
         updated_at = excluded.updated_at`,
      [sessionId, JSON.stringify(entries), Date.now()],
    );
  } catch {
    // The live session still answers; a missing snapshot only costs history.
  }
}

/**
 * Announce and persist one changed plan.
 *
 * The signal is what makes the panel follow a plan MID-TURN: ACP emits
 * `session-data-dirty` at turn end today, which left a running plan invisible
 * until the turn closed.
 */
export function noteAcpPlanChange(sessionId: string, entries: readonly unknown[]): void {
  if (!sessionId) return;
  emitRealtimeSignal('session-data-dirty', sessionId);
  void saveAcpPlanEntries(sessionId, entries);
}
