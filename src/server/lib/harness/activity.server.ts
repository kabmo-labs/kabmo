/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The sidebar row's activity clock for chats that ran on an ACP harness.
 *
 * omp writes a JSONL transcript, so `loadSidebarActivity` dates its row from
 * the file's newest entry and `frame-fold` republishes that per tool call. An
 * ACP agent writes no such file: the only persisted clock is
 * `harness_sessions.updated_at`, and nothing advanced it between turn
 * boundaries. A long run therefore kept the stamp it spawned with — measured
 * as a chat still streaming that stayed below chats untouched for days.
 *
 * The boundaries below are the ones omp's transcript moves on (a prompt opens
 * an entry, a message or a tool call closes one). Chunk updates are excluded:
 * `message_update` fires per token, and the row's age is a boundary, not a
 * character count.
 *
 * The signal is emitted only after the write LANDS, so the publish that reads
 * the row cannot run ahead of the stamp it is publishing.
 */

import { emitRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { touchHarnessSessionActivity } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';

/** Frames that mean the chat moved — the same points an omp transcript grows. */
const ACTIVITY_EVENTS: Readonly<Record<string, true>> = {
  user_turn: true,
  message_end: true,
  tool_execution_end: true,
  agent_start: true,
  agent_end: true,
};

/** Whether this frame advanced the chat's last activity. */
export function isActivityEvent(event: AgentEvent): boolean {
  return ACTIVITY_EVENTS[event.type] === true;
}

/**
 * Bump a recorded chat's stamp, then republish the activity topic.
 *
 * Best-effort, like the stream status: a run must not die because a label
 * could not be stored. Never throws into a frame handler.
 */
export async function noteAcpActivity(sessionId: string): Promise<void> {
  try {
    if (await touchHarnessSessionActivity(sessionId)) emitRealtimeSignal('sidebar-activity');
  } catch (error) {
    console.error(`[harness] could not advance the sidebar activity of ${sessionId}:`, error);
  }
}
