/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `/open` — open the last link the conversation mentioned.
 *
 * The scan runs over the loaded rows newest-first, including notice rows: omp's
 * `/open` reads the transcript it is showing, and a link the agent wrote in a
 * notice is still the last link. A draft or a model mention is not a link.
 */

import { useEffect } from 'preact/hooks';
import type { ChatMessageData } from '@kabmo-labs/kabmo-chat/contracts/chat';
import { subscribeClientSignal } from '@/client/lib/signals';

const LINK_RE = /https?:\/\/[^\s<>"'`)\]}]+/gi;

/** Trailing punctuation belongs to the sentence, not the URL. */
function trimLink(link: string): string {
  return link.replace(/[.,;:!?]+$/, '');
}

export function findLastLink(messages: readonly ChatMessageData[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    const sources = [message.content, message.notice, message.thinking].filter(
      (value): value is string => typeof value === 'string' && value.length > 0,
    );
    for (const source of sources) {
      const matches = source.match(LINK_RE);
      if (matches && matches.length > 0) return trimLink(matches[matches.length - 1]);
    }
  }
  return null;
}

export function useOpenLastLink(
  sessionId: string | null,
  messages: readonly ChatMessageData[],
  notice: (message: string, tone: 'success' | 'warning' | 'error') => void,
): void {
  useEffect(() => subscribeClientSignal('open-last-link', (payload) => {
    if (payload.sessionId !== sessionId) return;
    const link = findLastLink(messages);
    if (!link) {
      notice('No link in this conversation to open.', 'warning');
      return;
    }
    window.open(link, '_blank', 'noopener,noreferrer');
  }), [sessionId, messages, notice]);
}