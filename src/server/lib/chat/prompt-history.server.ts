/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's prompt recall (ArrowUp / ArrowDown).
 *
 * Written at the HTTP boundary where a client's prompt enters (the agent
 * routes), not inside the RPC dispatch: the dispatch also carries Kabmo's own
 * control prompts (`/kabmo-mode …`, title requests, goal kickoffs), and those
 * are not something the operator typed.
 */

import { getDb } from '@/server/db.server';
import { PROMPT_HISTORY_LIMIT } from '@/server/lib/chat/schema.server';
import { resolveSessionRef, folderIdForCwd } from '@/server/lib/sessions/resolve.server';
import { findSessionFileById } from '@kabmo-labs/kabmo-omp/session-locator';
import { scanSessionInfoCached } from '@kabmo-labs/kabmo-omp/session-scan/files';
import { sessionTitleFor } from '@kabmo-labs/kabmo-omp/session-sidebar';
import { loadHarnessSessionTitle } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import type { OmpSession } from '@kabmo-labs/kabmo-omp/contracts/session';
import type { PromptHistoryRecord } from '@/shared/types/prompt-history';

/**
 * Record one prompt the operator sent.
 *
 * A repeat of the session's newest entry is dropped: a refused send is retried
 * (and a queued item is delivered later) through the same route, and the
 * operator typed the text once. A failed write is logged, never thrown — the
 * prompt itself must not fail because its recall row did.
 */
export async function recordPrompt(sessionId: string | null, text: string): Promise<void> {
  const trimmed = text.trim();
  if (!sessionId || !trimmed) return;
  try {
    const db = await getDb();
    const last = await db.get<{ text: string }>(
      'SELECT text FROM prompt_history WHERE session_id = ? ORDER BY id DESC LIMIT 1',
      [sessionId],
    );
    if (last?.text === trimmed) return;
    await db.run('INSERT INTO prompt_history (session_id, text, created_at) VALUES (?, ?, ?)', [
      sessionId,
      trimmed,
      Date.now(),
    ]);
  } catch (error) {
    console.error('[prompt-history] could not record a prompt:', error);
  }
}

/**
 * The recall list, newest first.
 *
 * `sessionId` scopes it to one chat; `null` merges every session, which is what
 * a pending `new-…` chat asks for. Duplicates collapse to their newest
 * occurrence — the same prompt sent in two chats is one thing to recall.
 */
export async function listPrompts(sessionId: string | null, limit = PROMPT_HISTORY_LIMIT): Promise<string[]> {
  const records = await listPromptRecords(sessionId, limit);
  return records.map((record) => record.text);
}

/**
 * The same list with identity: the newest occurrence of each distinct prompt,
 * its session and title, and when it was sent. Used by Settings and the
 * command palette, which need to search, display and delete rows.
 */
export async function listPromptRecords(
  sessionId: string | null,
  limit = PROMPT_HISTORY_LIMIT,
): Promise<PromptHistoryRecord[]> {
  const db = await getDb();
  const rows = await db.all<{
    id: number;
    session_id: string;
    text: string;
    created_at: number;
    session_title: string | null;
  }>(
    `SELECT p.id, p.session_id, p.text, p.created_at, cs.title AS session_title
       FROM prompt_history p
       LEFT JOIN chat_sessions cs ON cs.session_id = p.session_id
      WHERE p.id IN (
        SELECT MAX(id) FROM prompt_history
        ${sessionId ? 'WHERE session_id = ?' : ''}
        GROUP BY text
      )
      ORDER BY p.id DESC
      LIMIT ?`,
    sessionId ? [sessionId, limit] : [limit],
  );
  const sessionLabels = await resolveSessionLabels(rows.map((row) => row.session_id));
  return rows.map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    text: row.text,
    createdAt: row.created_at,
    sessionTitle: realTitle(row.session_title, row.session_id) ?? sessionLabels.get(row.session_id)?.title ?? null,
    workspaceName: sessionLabels.get(row.session_id)?.workspaceName ?? null,
  }));
}

function cleanLabel(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * `chat_sessions` is seeded with a `Session <id>` placeholder when a real omp
 * chat is first opened before its title is resolved. That placeholder is not
 * a title: keep resolving through the harness record and the omp session scan,
 * and never echo the raw UUID into the history list.
 */
function realTitle(value: unknown, sessionId: string): string | null {
  const label = cleanLabel(value);
  if (!label || label === sessionId || label === `Session ${sessionId}`) return null;
  return label;
}

/** Resolve the title and workspace folder name for every distinct session once. */
async function resolveSessionLabels(sessionIds: readonly string[]): Promise<Map<string, { title: string | null; workspaceName: string | null }>> {
  const labels = new Map<string, { title: string | null; workspaceName: string | null }>();
  const db = await getDb();
  const folderByCwd = new Map<string, string | null>();
  const uniqueIds = [...new Set(sessionIds)];
  const CONCURRENCY = 6;

  const resolveOne = async (sessionId: string): Promise<void> => {
    let title: string | null = null;
    let workspaceName: string | null = null;
    try {
      // Mock sessions live in the numeric `sessions` table with their folder.
      const mockRow = await db.get<{ title: string; workspace_name: string | null }>(
        `SELECT s.title, f.name AS workspace_name
           FROM sessions s
           LEFT JOIN workspace_folders f ON f.id = s.folder_id
          WHERE CAST(s.id AS TEXT) = ?`,
        [sessionId],
      );
      if (mockRow) {
        title = realTitle(mockRow.title, sessionId);
        workspaceName = cleanLabel(mockRow.workspace_name);
      }

      const ref = await resolveSessionRef(sessionId);
      if (ref.cwd && !workspaceName) {
        if (!folderByCwd.has(ref.cwd)) {
          const folderId = await folderIdForCwd(ref.cwd).catch(() => null);
          if (folderId !== null) {
            const folder = await db.get<{ name: string }>('SELECT name FROM workspace_folders WHERE id = ?', [folderId]);
            folderByCwd.set(ref.cwd, cleanLabel(folder?.name));
          } else {
            folderByCwd.set(ref.cwd, null);
          }
        }
        workspaceName = folderByCwd.get(ref.cwd) ?? null;
      }

      if (!title) title = realTitle(await loadHarnessSessionTitle(sessionId).catch(() => ''), sessionId);
      if (!title) {
        const filePath = await findSessionFileById(sessionId);
        const info = filePath ? await scanSessionInfoCached(filePath) : undefined;
        if (info) {
          const session: OmpSession = {
            path: info.path,
            id: info.id,
            cwd: info.cwd,
            name: info.title,
            created: info.created.toISOString(),
            modified: info.modified.toISOString(),
            messageCount: info.messageCount,
            firstMessage: info.firstMessage,
          };
          title = cleanLabel(sessionTitleFor(session));
        }
      }
    } catch {
      // A deleted or unreadable session still returns its prompt text; labels
      // fall back to the neutral UI placeholder instead of the raw UUID.
    }
    labels.set(sessionId, { title, workspaceName });
  };

  for (let index = 0; index < uniqueIds.length; index += CONCURRENCY) {
    await Promise.all(uniqueIds.slice(index, index + CONCURRENCY).map(resolveOne));
  }
  return labels;
}

/** Delete one recorded prompt by id. Returns false when the row is gone. */
export async function deletePromptRecord(id: number): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('DELETE FROM prompt_history WHERE id = ?', [id]);
  return result.changes > 0;
}

/**
 * Clear every recorded prompt, or only one session's rows. Returns the number
 * of deleted rows so the caller can report what actually happened.
 */
export async function clearPromptHistory(sessionId: string | null = null): Promise<number> {
  const db = await getDb();
  const result = sessionId
    ? await db.run('DELETE FROM prompt_history WHERE session_id = ?', [sessionId])
    : await db.run('DELETE FROM prompt_history');
  return result.changes;
}
