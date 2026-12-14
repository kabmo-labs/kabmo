/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Fold one streamed user turn into the timeline.
 *
 * Three kinds arrive here: the echo of the optimistic first send, the echo of
 * a steering prompt whose optimistic row is still waiting with a spinner, and
 * a follow-up delivery that had no optimistic row at all. They share one
 * matcher so a steering echo can never render beside its pending row.
 */

import type { ChatMessageData } from '@/shared/types';
import { parseOrchestrationBlock } from '@kabmo-labs/kabmo-app-contracts/notice';
import {
  appendBeforePendingSteers,
  isPendingSteerRow,
  settlePendingSteerRow,
} from '@/shared/lib/chat/timeline/pending-steer';

export interface UserEchoContext {
  optimisticUserIdRef: { current: string | null };
  pendingUserDisplaysRef: { current: { sent: string; display: string }[] };
  aiPlaceholderIdRef: { current: string | null };
}

function displayFor(ctx: UserEchoContext, msg: ChatMessageData): string | undefined {
  return ctx.pendingUserDisplaysRef.current.find(
    (entry) => msg.content === entry.sent
      || msg.content.startsWith(entry.sent)
      || entry.sent.startsWith(msg.content),
  )?.display;
}

/** Match the pending steering row this echo belong to, if any. */
function pendingSteerIndex(prev: ChatMessageData[], display: string | undefined, echo: string): number {
  return prev.findIndex((row) => {
    if (!isPendingSteerRow(row)) return false;
    const wanted = display ?? echo;
    return row.content.trim() === wanted.trim() || row.content === echo;
  });
}

function reconcileOptimisticUser(
  row: ChatMessageData,
  msg: ChatMessageData,
  echoed: string,
): ChatMessageData {
  return {
    ...msg,
    id: msg.id,
    content: parseOrchestrationBlock(echoed) ? msg.content : row.content,
    date: row.date,
    attachments: msg.attachments?.length ? msg.attachments : row.attachments,
  };
}

/**
 * Apply a user echo to the current rows. `finalize` swaps an existing row by id
 * instead of leaving it untouched (the message_end pass). Returns the same
 * array when an update changes nothing.
 */
export function applyUserEcho(
  prev: ChatMessageData[],
  msg: ChatMessageData,
  ctx: UserEchoContext,
  finalize: boolean,
): ChatMessageData[] {
  if (prev.some((row) => row.id === msg.id)) {
    return finalize ? prev.map((row) => (row.id === msg.id ? msg : row)) : prev;
  }

  const pendingId = ctx.optimisticUserIdRef.current;
  if (pendingId) {
    const index = prev.findIndex((row) => row.id === pendingId);
    if (index !== -1) {
      ctx.optimisticUserIdRef.current = null;
      const echoed = typeof msg.content === 'string' ? msg.content : '';
      const reconciled = reconcileOptimisticUser(prev[index], msg, echoed);
      return [...prev.slice(0, index), reconciled, ...prev.slice(index + 1)];
    }
  }

  const display = displayFor(ctx, msg);
  const echo = typeof msg.content === 'string' ? msg.content : '';
  const steerIndex = pendingSteerIndex(prev, display, echo);
  if (steerIndex !== -1) {
    const pending = prev[steerIndex];
    const reconciled = settlePendingSteerRow({
      ...msg,
      content: pending.content,
      date: pending.date,
      startedAt: pending.startedAt ?? msg.startedAt,
      attachments: msg.attachments?.length ? msg.attachments : pending.attachments,
    });
    return [...prev.slice(0, steerIndex), reconciled, ...prev.slice(steerIndex + 1)];
  }

  const userMsg = display !== undefined ? { ...msg, content: display } : msg;
  const placeholderId = ctx.aiPlaceholderIdRef.current;
  // A steering echo has no early committed row and must land below the
  // assistant segment that is still streaming.
  if (display !== undefined) return appendBeforePendingSteers(prev, userMsg);
  if (placeholderId && prev.some((row) => row.id === placeholderId)) {
    const index = prev.findIndex((row) => row.id === placeholderId);
    return [...prev.slice(0, index), userMsg, ...prev.slice(index)];
  }
  return [...prev, userMsg];
}
