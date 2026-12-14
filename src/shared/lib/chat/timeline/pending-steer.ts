/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Transient rendering helpers for a steering prompt.
 *
 * A steer is accepted while the current assistant stream is still running, and
 * omp does not echo the user turn until it consumes the steer. Without an
 * optimistic row the prompt the operator just sent vanished from the timeline
 * for that whole window. The row carries `pendingSteer` until the echo arrives
 * or the stream settles; the marker is UI-only and never persisted.
 */

import type { ChatMessageData } from '@/shared/types';

/** True while a steering prompt is waiting to be picked up by the stream. */
export function isPendingSteerRow(msg: ChatMessageData | null | undefined): boolean {
  return msg?.pendingSteer === true;
}

/** Drop the transient marker from one settled row (same object when absent). */
export function settlePendingSteerRow(msg: ChatMessageData): ChatMessageData {
  if (!isPendingSteerRow(msg)) return msg;
  const next = { ...msg };
  delete next.pendingSteer;
  return next;
}

/** Drop the transient marker from every pending steering row. */
export function settlePendingSteers(messages: ChatMessageData[]): ChatMessageData[] {
  if (!messages.some(isPendingSteerRow)) return messages;
  return messages.map(settlePendingSteerRow);
}

/**
 * Insert a streamed row BEFORE trailing pending steering rows, so the
 * steering message always renders below the assistant stream — even when the
 * stream opens a new segment while the steer is still waiting.
 */
export function appendBeforePendingSteers(messages: ChatMessageData[], row: ChatMessageData): ChatMessageData[] {
  let index = messages.length;
  while (index > 0 && isPendingSteerRow(messages[index - 1])) index -= 1;
  if (index === messages.length) return [...messages, row];
  return [...messages.slice(0, index), row, ...messages.slice(index)];
}

/** Persisted rows omit the transient marker; JSON drops undefined fields. */
export function stripPendingSteerForPersist<T extends ChatMessageData>(messages: T[]): T[] {
  return messages.map((row) => {
    if (!isPendingSteerRow(row)) return row;
    const next = { ...row };
    delete next.pendingSteer;
    return next;
  });
}
