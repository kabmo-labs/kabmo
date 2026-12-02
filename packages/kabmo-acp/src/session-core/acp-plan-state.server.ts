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
import { isRecord } from '@kabmo-labs/kabmo-guards';
import type { AcpPlanDocument } from '@kabmo-labs/kabmo-acp/control/acp-plan';
import { rebuildAcpPlanFromFrames } from '@kabmo-labs/kabmo-acp/session-core/acp-frames.server';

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

/** The markdown plans a session last published, or null when none was written. */
export async function loadAcpPlanDocuments(sessionId: string): Promise<AcpPlanDocument[] | null> {
  if (!sessionId) return null;
  try {
    const db = await getDb();
    const row = await db.get<{ documents: string }>(
      'SELECT documents FROM acp_plan_documents WHERE session_id = ?',
      [sessionId],
    );
    if (!row) return null;
    const parsed: unknown = JSON.parse(row.documents);
    if (!Array.isArray(parsed)) return null;
    return parsed.flatMap((value) => {
      const record = isRecord(value) ? value : undefined;
      if (!record || typeof record.planId !== 'string' || typeof record.content !== 'string') return [];
      return [{
        planId: record.planId,
        content: record.content,
        updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : 0,
      }];
    });
  } catch {
    return null;
  }
}

export async function saveAcpPlanDocuments(
  sessionId: string,
  documents: readonly AcpPlanDocument[],
): Promise<void> {
  if (!sessionId) return;
  try {
    const db = await getDb();
    await db.run(
      `INSERT INTO acp_plan_documents (session_id, documents, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         documents = excluded.documents,
         updated_at = excluded.updated_at`,
      [sessionId, JSON.stringify(documents), Date.now()],
    );
  } catch {
    // The live session still answers; a missing snapshot only costs history.
  }
}

export interface AcpPlanSnapshot {
  entries: unknown[];
  documents: AcpPlanDocument[];
}

/**
 * A closed ACP session's two panel payloads, with one compatibility step.
 *
 * The snapshots are the fast path. A session recorded before they existed has
 * none, but its `acp_frames` hold the `update_steps`/plan frames — replaying
 * those and saving the result is what makes an old chat's panel show the list
 * the agent actually had instead of "no todo list".
 */
export async function loadAcpPlanSnapshot(sessionId: string): Promise<AcpPlanSnapshot | null> {
  const entries = await loadAcpPlanEntries(sessionId);
  const documents = await loadAcpPlanDocuments(sessionId);
  if (entries !== null || documents !== null) {
    return { entries: entries ?? [], documents: documents ?? [] };
  }
  const rebuilt = await rebuildAcpPlanFromFrames(sessionId);
  if (!rebuilt) return null;
  void saveAcpPlanEntries(sessionId, rebuilt.entries);
  void saveAcpPlanDocuments(sessionId, rebuilt.documents);
  return rebuilt;
}

/**
 * Announce and persist one changed plan.
 *
 * The signal is what makes the panels follow a plan MID-TURN: ACP emits
 * `session-data-dirty` at turn end today, which left a running plan invisible
 * until the turn closed. Both the Todos list and the Plan documents are saved,
 * because one tool call can move either panel.
 */
export function noteAcpPlanChange(
  sessionId: string,
  entries: readonly unknown[],
  documents: readonly AcpPlanDocument[] = [],
): void {
  if (!sessionId) return;
  emitRealtimeSignal('session-data-dirty', sessionId);
  void saveAcpPlanEntries(sessionId, entries);
  void saveAcpPlanDocuments(sessionId, documents);
}
