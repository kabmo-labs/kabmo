/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Deleting a session: the transcript on disk, its subagent artifacts, and every
 * Kabmo-side row keyed to the session id.
 *
 * The transcript is authoritative — omp's own session listing is derived from
 * the JSONL alone — so a delete that removed only Kabmo's rows would see
 * the session come straight back on the next sidebar scan. What "delete" means
 * here, in one place:
 *
 *   - the session JSONL, plus any `<name>.jsonl.bak-*` copy an earlier rewind
 *     left beside it (a full copy of the same transcript: leaving it behind
 *     would mean the conversation was not actually deleted);
 *   - its sibling artifacts directory, which holds the subagent transcripts;
 *   - the `archived_sessions`, `pinned_sessions`, `session_ui_state`,
 *     `session_stream_state`, `queued_messages` and `chat_sessions` rows for
 *     that id;
 *   - the `harness_sessions`, `harness_goal_state` and `harness_usage_state`
 *     rows, which are the WHOLE record of a chat that ran on an ACP agent (its
 *     transcript is written by nobody Kabmo can read) and its resume id, goal
 *     and token usage besides;
 *   - in mock mode the demo `sessions` row and its `files` tree.
 *
 * The caller owns the process: a live omp child MUST be destroyed before this
 * runs, because omp flushes its session state on shutdown and would otherwise
 * recreate the file this just removed. Side-question rows and workspaces are
 * the btw module's business (`purgeBtwForSession`).
 */

import fs from 'fs';
import path from 'path';
import { getDb } from '@/server/db.server';
import type { DbClient } from '@kabmo-labs/kabmo-db/client';
import { findSessionFileById } from '@kabmo-labs/kabmo-omp/session-locator';
import { clearSessionFileCaches } from '@kabmo-labs/kabmo-omp/session-scan/files';
import { invalidateOmpSidebarData } from '@kabmo-labs/kabmo-omp/session-reader';
import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { failWaitingOn } from '@/server/lib/waiting/store.server';
import { siblingDirForSession } from '@kabmo-labs/kabmo-omp/subagent/history-paths';
import { isSinglePathSegment } from '@kabmo-labs/kabmo-paths/path-segment';
import { deleteSessionRelations } from '@kabmo-labs/kabmo-session/relations/relations.server';
import { removeSessionMcpOverlay } from '@/server/lib/mcp/session-overlay.server';
import { purgeChangeJournal } from '@/server/lib/changes/purge.server';
import { markSessionDeleted } from '@kabmo-labs/kabmo-session/deleted';

export interface SessionPurgeResult {
  /** Something keyed to this id existed — a transcript, a mock session row, or
   *  a Kabmo row. False means the id resolved nowhere at all. */
  found: boolean;
  fileRemoved: boolean;
  artifactsRemoved: boolean;
}

/**
 * Kabmo rows keyed by a session id. Every statement is a no-op when the id
 * matches nothing, which is what makes one purge serve both modes: real
 * sessions (omp UUIDs, present on disk only) and mock ones (numeric ids in
 * `sessions`).
 *
 * `files` carries a FOREIGN KEY to `sessions` and `foreign_keys` is ON, so its
 * children go before the session row or the delete is refused.
 */
const SESSION_ROW_DELETES: readonly (readonly [string, string])[] = [
  ['archived_sessions', 'session_id'],
  ['pinned_sessions', 'session_id'],
  ['session_ui_state', 'session_id'],
  ['session_stream_state', 'session_id'],
  ['queued_messages', 'session_id'],
  ['prompt_history', 'session_id'],
  ['chat_sessions', 'session_id'],
  // The server-side recorder's fallback for a chat no tab ever wrote. It is a
  // second copy of the same conversation, so a delete that left it behind would
  // resurrect the transcript on the next open.
  ['acp_transcripts', 'session_id'],
  // The raw `session/update` log the context panel's Raw Messages view reads.
  ['acp_frames', 'session_id'],
  // The last plan list the Todos panel would draw for a closed ACP chat, and
  // the markdown documents its Plan panel reads.
  ['acp_plan_state', 'session_id'],
  ['acp_plan_documents', 'session_id'],
  ['files', 'session_id'],
  // An ACP chat has no transcript for the scan to lose: `harness_sessions` IS
  // its row, so leaving it behind both refused the delete as "not found" (nothing
  // else matched) and, for `omp-acp` whose JSONL did exist, re-listed the chat
  // from the record the moment the file was gone. The goal and usage rows are
  // keyed to the same id and would otherwise outlive the chat they describe.
  ['harness_sessions', 'session_id'],
  ['harness_goal_state', 'session_id'],
  ['harness_usage_state', 'session_id'],
  // The per-session MCP overrides and the agent-dir overlay they build. The
  // row is keyed to the id; the directory is removed below.
  ['session_mcp_state', 'session_id'],
  // An ACP chat's standing "always allow" decisions. A deleted chat that kept
  // them would re-approve the same commands if its id were ever reused.
  ['acp_permission_grants', 'session_id'],
  // A chat-wide "approve all" is scoped to the chat it was granted in.
  ['session_approval_state', 'session_id'],
];

async function purgeKabmoRows(db: DbClient, sessionId: string): Promise<number> {
  let changes = 0;
  for (const [table, column] of SESSION_ROW_DELETES) {
    const result = await db.run(`DELETE FROM ${table} WHERE ${column} = ?`, [sessionId]);
    changes += result.changes ?? 0;
  }
  const mockRow = await db.run('DELETE FROM sessions WHERE id = ?', [sessionId]);
  // The tree's own rows: this session's relation, incoming edges that would
  // otherwise point at a dead id, and its pending notice/token rows. Cascading
  // DELETE of dependents is a separate, deliberate path (M19).
  await deleteSessionRelations(sessionId).catch(() => {});
  return changes + (mockRow.changes ?? 0);
}

/** Remove the transcript and the `.bak-*` copies beside it. */
async function removeTranscript(filePath: string): Promise<boolean> {
  const existed = await Bun.file(filePath).exists();
  await fs.promises.rm(filePath, { force: true });
  const dir = path.dirname(filePath);
  const prefix = `${path.basename(filePath)}.bak-`;
  try {
    for (const entry of await fs.promises.readdir(dir)) {
      if (entry.startsWith(prefix)) await fs.promises.rm(path.join(dir, entry), { force: true });
    }
  } catch {
    // A backup that cannot be listed is not worth failing a delete the
    // transcript half of which already succeeded.
  }
  return existed;
}

/**
 * Purge everything Kabmo and the agent directory hold for `sessionId`.
 * `sessionId` must be a single safe path segment — it names the artifacts
 * directory — which the route validates before calling.
 */
export async function purgeSessionData(sessionId: string): Promise<SessionPurgeResult> {
  // Second gate, independent of the route's: an id that is not one segment
  // would make `siblingDirForSession` and the btw purge resolve outside the
  // session it names. Refusing here means a future caller that forgets the
  // route's guard still cannot widen the blast radius.
  if (!isSinglePathSegment(sessionId)) {
    return { found: false, fileRemoved: false, artifactsRemoved: false };
  }

  const filePath = await findSessionFileById(sessionId);
  let fileRemoved = false;
  let artifactsRemoved = false;
  if (filePath) {
    fileRemoved = await removeTranscript(filePath);
    const artifactsDir = siblingDirForSession(filePath);
    // `stat`, not `Bun.file().exists()`: the latter answers for regular files
    // only and reports a directory as absent, which would claim every session
    // had no subagent transcripts.
    artifactsRemoved = await fs.promises
      .stat(artifactsDir)
      .then((stats) => stats.isDirectory(), () => false);
    await fs.promises.rm(artifactsDir, { recursive: true, force: true });
  }

  const db = await getDb();
  const rowChanges = await purgeKabmoRows(db, sessionId);
  // The tombstone is written HERE, with the purge, not by the route: a future
  // caller that removes a session must not be able to skip it. Without it an
  // imported chat returns on the next pass, because the agent's store is the
  // source the import copies from.
  await markSessionDeleted(sessionId);
  // The overlay is a temp directory, not a row: a deleted session must not
  // leave one behind for a future id to inherit.
  await removeSessionMcpOverlay(sessionId);
  // The change journal holds file contents; a deleted session must not keep a
  // copy of every file the run touched.
  await purgeChangeJournal(sessionId);

  // A prompt waiting on this session will never be released: the dependency is
  // gone. Fail it BY NAME rather than letting it wait for a session that no
  // longer exists — and keep the row, because its error text is the only thing
  // that tells the user what happened to the prompt they wrote.
  const strandedPrompts = await failWaitingOn(sessionId, 'The session being waited for was deleted.');
  if (strandedPrompts > 0) emitRealtimeSignal('waiting-changed');

  // Both caches outlive the mutation by their own keys: the file list/scan pair
  // is mtime-keyed (a delete bumps the parent directory, but the memo can still
  // answer first) and the sidebar dataset is TTL'd, so without this the deleted
  // row is served back to the refresh that follows the delete.
  clearSessionFileCaches();
  invalidateOmpSidebarData();

  emitRealtimeSignal('sidebar-structure');

  return {
    found: Boolean(filePath) || rowChanges > 0,
    fileRemoved,
    artifactsRemoved,
  };
}
