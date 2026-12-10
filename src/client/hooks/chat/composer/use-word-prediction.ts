/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's word-completion ghost, fed by omp's `predict_word` side
 * channel through `/api/sessions/:id/predict-word`.
 *
 * The request is deliberately lazy: a pause short enough to be typing must not
 * reach the daemon, and a newer draft must cancel the older request instead of
 * letting its suffix land under the caret. Feedback is sent the way the TUI
 * sends it — accepted on insert, typed-past when the draft changes without
 * taking the suggestion — so the engine can learn from the operator's habit
 * instead of only from its own guesses.
 */

import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { canPredictWord } from '@/shared/lib/chat/composer/word-prediction';

/** Pause before asking for a suffix; below this a draft is still being typed. */
export const WORD_PREDICTION_DEBOUNCE_MS = 250;
/** A ghost that arrives later than this is no longer about the visible draft. */
export const WORD_PREDICTION_CLIENT_TIMEOUT_MS = 8_000;

interface Suggestion {
  sessionId: string;
  text: string;
  cursor: number;
  suffix: string;
}

export interface UseWordPredictionOptions {
  value: string;
  cursor: number;
  hasSelection: boolean;
  sessionId?: string | null;
  /** False while the composer is disabled, composing, or the picker is open. */
  enabled: boolean;
}

export interface WordPredictionController {
  /** The suffix to render as ghost text at the caret, if one is ready. */
  suffix: string | null;
  /** Report the shown suffix as accepted and retire it. */
  accept: () => void;
}

async function sendFeedback(suggestion: Suggestion, accepted: boolean): Promise<void> {
  try {
    await fetch(`/api/sessions/${encodeURIComponent(suggestion.sessionId)}/predict-word/feedback`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        text: suggestion.text,
        cursor: suggestion.cursor,
        suggestion: suggestion.suffix,
        accepted,
      }),
      keepalive: true,
    });
  } catch {
    // Feedback is telemetry to the prediction engine; a lost report must not
    // surface in the composer.
  }
}

export function useWordPrediction({
  value,
  cursor,
  hasSelection,
  sessionId,
  enabled,
}: UseWordPredictionOptions): WordPredictionController {
  const [suffix, setSuffix] = useState<string | null>(null);
  const shownRef = useRef<Suggestion | null>(null);
  const inputRef = useRef({ value, cursor, sessionId });
  inputRef.current = { value, cursor, sessionId };

  // The draft moved without taking the suggestion: tell the engine it was
  // typed past, then drop it. Acceptance clears `shownRef` first, so this never
  // reports an accepted suffix as ignored. A blur or a picker opening retires
  // the ghost silently — the draft did not change, so there is nothing to
  // teach the engine.
  useEffect(() => {
    const shown = shownRef.current;
    if (!shown) return;
    const sameAnchor = shown.text === value && shown.cursor === cursor && shown.sessionId === sessionId;
    if (sameAnchor && enabled) return;
    shownRef.current = null;
    setSuffix(null);
    if (!sameAnchor) void sendFeedback(shown, false);
  }, [value, cursor, sessionId, enabled]);

  useEffect(() => {
    setSuffix(null);
    if (!enabled || hasSelection || !sessionId || sessionId.startsWith('new-')) return;
    if (!canPredictWord(value, cursor)) return;

    const controller = new AbortController();
    const input = { text: value, cursor, sessionId };
    const timer = setTimeout(() => {
      const timeout = setTimeout(() => controller.abort(), WORD_PREDICTION_CLIENT_TIMEOUT_MS);
      void fetch(`/api/sessions/${encodeURIComponent(sessionId)}/predict-word`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: value, cursor }),
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) return undefined;
          return (await response.json()) as { suffix?: unknown };
        })
        .then((data) => {
          clearTimeout(timeout);
          if (controller.signal.aborted) return;
          const current = inputRef.current;
          if (current.value !== input.text || current.cursor !== input.cursor || current.sessionId !== input.sessionId) {
            return;
          }
          if (typeof data?.suffix !== 'string' || data.suffix.length === 0) return;
          const suggestion = { ...input, suffix: data.suffix };
          shownRef.current = suggestion;
          setSuffix(data.suffix);
        })
        .catch(() => {
          clearTimeout(timeout);
          // A timeout, an aborted request or a child without the command simply
          // means no ghost text; the draft is never blocked on it.
        });
    }, WORD_PREDICTION_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, cursor, hasSelection, sessionId, enabled]);

  const accept = useCallback(() => {
    const shown = shownRef.current;
    if (!shown) return;
    shownRef.current = null;
    setSuffix(null);
    void sendFeedback(shown, true);
  }, []);

  return { suffix, accept };
}
