/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * omp's word-completion commands over RPC.
 *
 * `predict_word` is a side channel, not a turn: rpc-mode dispatches it while a
 * prompt is streaming, replaces a queued request with the newer one, and
 * answers `{ suffix }` for the prose word ending at `cursor`. The command has a
 * long ceiling upstream (155 s) because a request may wait out a cold daemon
 * start; a Web ghost text has no use for a reply that late, so Kabmo caps its
 * own wait and treats a timeout as "no suggestion".
 *
 * `predict_word_feedback` teaches the engine whether a shown suffix was used;
 * it is fire-and-forget, like the TUI's own feedback call.
 */

/** A prediction older than this is no longer useful as inline ghost text. */
export const WORD_PREDICTION_TIMEOUT_MS = 20_000;
/** Feedback whose reply never matters must not hold a request open. */
export const WORD_PREDICTION_FEEDBACK_TIMEOUT_MS = 5_000;
/** Longest suffix a word-completion engine may return or we may report. */
export const MAX_WORD_SUFFIX_CHARS = 500;

/** The narrow process surface these two helpers need. */
export interface WordPredictionProc {
  sendCommand<T = unknown>(command: { type: string; [key: string]: unknown }, timeoutMs?: number): Promise<T>;
}

/** The suffix to ghost at `cursor`, or null when omp has nothing to add. */
export async function requestWordPrediction(
  proc: WordPredictionProc,
  text: string,
  cursor: number,
): Promise<string | null> {
  const suffix = await proc.sendCommand<string | null>(
    { type: 'predict_word', text, cursor },
    WORD_PREDICTION_TIMEOUT_MS,
  );
  return typeof suffix === 'string' && suffix.length > 0 && suffix.length <= MAX_WORD_SUFFIX_CHARS ? suffix : null;
}

/** Report a shown suffix as accepted, or typed past. */
export async function reportWordPrediction(
  proc: WordPredictionProc,
  input: { text: string; cursor: number; suggestion: string; accepted: boolean },
): Promise<void> {
  await proc.sendCommand(
    {
      type: 'predict_word_feedback',
      text: input.text,
      cursor: input.cursor,
      suggestion: input.suggestion,
      accepted: input.accepted,
    },
    WORD_PREDICTION_FEEDBACK_TIMEOUT_MS,
  );
}
