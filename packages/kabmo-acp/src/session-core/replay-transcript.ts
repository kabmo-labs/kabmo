/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The transcript a restore replayed, as the rows the timeline renders.
 *
 * A restore resumes a chat through `session/resume` with `replayFrom`, and the
 * agent answers with the ordinary `session/update` frames a live turn produces.
 * Those reach `AcpSession` BEFORE the session is usable, so they cannot ride
 * the stream a client subscribes to later — they are collected and reduced here
 * into the same `ChatMessageData` rows `toChatMessage` builds for an omp
 * transcript. Persisting that result is what makes the next open a normal read:
 * no agent, no auth, no second replay.
 *
 * The reducer takes the LAST frame per message id: the mapper emits an
 * accumulated snapshot on every update, so the last one is the settled message.
 * A `message_end` that follows adds duration/completion, which is why it wins.
 */

import { toChatMessage } from '@kabmo-labs/kabmo-omp/messages-map';
import { normalizeMessageTools } from '@kabmo-labs/kabmo-chat/tool/normalize';
import type { OmpMessageEntry } from '@kabmo-labs/kabmo-omp/session-parse/messages-parse';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';

const MESSAGE_EVENT_TYPES: Record<string, true> = {
  message_start: true,
  message_update: true,
  message_end: true,
};

/**
 * One frame's message as a timeline row, or null when it carries none.
 *
 * Shared by the replay reducer and the live recorder so a restored row and a
 * recorded row are built by the same rule.
 */
export function chatMessageFromEvent(event: AgentEvent): ChatMessageData | null {
  const message = event.message;
  if (!message || typeof message !== 'object' || Array.isArray(message)) return null;
  const record = message as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id : '';
  if (!id) return null;
  const timestamp = typeof record.timestamp === 'number' || typeof record.timestamp === 'string'
    ? record.timestamp
    : undefined;
  const entry = {
    type: 'message',
    id,
    ...(timestamp !== undefined ? { timestamp } : {}),
    message: record,
  } as unknown as OmpMessageEntry;
  const converted = toChatMessage(entry);
  // Replay frames never cross the realtime fanout, so the server normalizer
  // runs here too — otherwise a restored chat would show the JSON fallback for
  // every tool row while the same chat's live rows showed panels.
  return converted === null ? null : normalizeMessageTools(converted);
}

/** How much of a row is present: the text, the thinking, the tool output. */
function rowWeight(row: ChatMessageData): number {
  const text = typeof row.content === 'string' ? row.content.length : 0;
  const thinking = typeof row.thinking === 'string'
    ? row.thinking.length
    : (row.thinking?.thought?.length ?? 0);
  const tools = (row.toolCalls ?? []).reduce(
    (total, call) => total + (typeof call.output === 'string' ? call.output.length : 0),
    0,
  );
  return text + thinking + tools;
}

/**
 * Whether `candidate` is further along than `current` for the same row id.
 *
 * The same assistant row exists in BOTH tables: `chat_sessions` holds the tab's
 * snapshot (persisted on `message_end`, which for an ACP turn happens at every
 * row boundary — including while the NEXT row is already streaming), and
 * `acp_transcripts` holds the recorder's fold. Comparing only `startedAt`
 * called those two copies equal, so a finished answer never replaced the
 * mid-stream snapshot and the reopened chat showed the last message cut off.
 * A completed row beats a streaming one; otherwise the longer body wins.
 */
function rowAhead(candidate: ChatMessageData, current: ChatMessageData): boolean {
  const candidateDone = typeof candidate.completedAt === 'number';
  const currentDone = typeof current.completedAt === 'number';
  if (candidateDone !== currentDone) return candidateDone;
  return rowWeight(candidate) > rowWeight(current);
}

/**
 * The recorded rows over the client's row, keeping what only the client has.
 *
 * A tab's copy carries attachment chips and notice rows this fold does not
 * build; replacing it wholesale would drop them. Rows are matched by message
 * id, and a user turn by its text (the composer's optimistic id is local to the
 * tab, so the same prompt has two ids).
 */
export function mergeTranscripts(
  recorded: readonly ChatMessageData[],
  stored: readonly ChatMessageData[],
): ChatMessageData[] {
  if (stored.length === 0) return [...recorded];
  const merged = [...stored];
  const indexById = new Map(merged.map((row, index) => [row.id, index]));
  const userIdByText = new Map<string, string>();
  for (const row of merged) {
    if (row.role === 'user' && row.content.trim()) userIdByText.set(row.content.trim(), row.id);
  }
  for (const row of recorded) {
    const existing = indexById.get(row.id);
    if (existing !== undefined) {
      if (rowAhead(row, merged[existing])) merged[existing] = row;
      continue;
    }
    if (row.role === 'user' && userIdByText.has(row.content.trim())) continue;
    indexById.set(row.id, merged.length);
    merged.push(row);
    if (row.role === 'user' && row.content.trim()) userIdByText.set(row.content.trim(), row.id);
  }
  return merged;
}

export function transcriptFromReplay(events: readonly AgentEvent[]): ChatMessageData[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const event of events) {
    if (!MESSAGE_EVENT_TYPES[event.type]) continue;
    const message = event.message;
    if (!message || typeof message !== 'object' || Array.isArray(message)) continue;
    const record = message as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id : '';
    if (!id) continue;
    byId.set(id, record);
  }
  const out: ChatMessageData[] = [];
  for (const message of byId.values()) {
    const converted = chatMessageFromEvent({ type: 'message_end', message });
    if (converted) out.push(converted);
  }
  return out;
}
