/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Shared session-message source resolution for the telemetry endpoints.
 * Source priority: omp session JSONL on disk, then Kabmo DB copy for
 * chat-created sessions, then mock data — so /api/telemetry/context and
 * /api/telemetry/raw-messages always agree on where a session's turns live.
 */

import { getDb } from '@/server/db.server';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';
import { getSessionData } from '@/client/data/mock/chat';
import { findSessionFileById } from '@kabmo-labs/kabmo-omp/session-locator';
import { loadAcpTranscript } from '@kabmo-labs/kabmo-acp/session-core/session-transcript.server';
import { mergeTranscripts } from '@kabmo-labs/kabmo-acp/session-core/replay-transcript';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';

export interface JsonlSessionSource {
  kind: 'jsonl';
  filePath: string;
}

export interface MessageSessionSource {
  kind: 'messages';
  title: string;
  messages: unknown[];
}

export type SessionSource = JsonlSessionSource | MessageSessionSource;

export async function loadSessionSource(sessionId: string | null): Promise<SessionSource | null> {
  if (isMockMode()) {
    if (!sessionId) return null;
    const sessionMock = getSessionData(sessionId);
    if (sessionMock && sessionMock.messages && sessionMock.messages.length > 0) {
      return { kind: 'messages', title: sessionMock.title, messages: sessionMock.messages };
    }
    return null;
  }

  const db = await getDb();
  if (!sessionId) return null;

  // JSONL-first: omp sessions live on disk, so the raw panel shows full entries.
  const filePath = await findSessionFileById(sessionId);
  if (filePath) return { kind: 'jsonl', filePath };

  // Chat-created sessions have no JSONL on disk — fall back to the DB copy.
  const existing = await db.get('SELECT * FROM chat_sessions WHERE session_id = ?', [sessionId]);
  let parsedMessages: unknown[] = [];
  if (existing) {
    try {
      const parsed: unknown = JSON.parse(existing.messages);
      if (Array.isArray(parsed)) parsedMessages = parsed;
    } catch {
      parsedMessages = [];
    }
  }

  // An ACP chat's server-side recorder writes `acp_transcripts`; `chat_sessions`
  // is the client's copy. Merge the two the way the chat loader does, so the
  // raw panel agrees with the timeline and a mid-stream `chat_sessions` row
  // never hides the recorder's finished copy.
  const recorded = await loadAcpTranscript(sessionId).catch(() => []);
  if (recorded.length > 0) {
    return {
      kind: 'messages',
      title: existing?.title || `Session ${sessionId}`,
      messages: mergeTranscripts(recorded, parsedMessages as ChatMessageData[]),
    };
  }

  if (existing) {
    return { kind: 'messages', title: existing.title || `Session ${sessionId}`, messages: parsedMessages };
  }
  return null;
}
