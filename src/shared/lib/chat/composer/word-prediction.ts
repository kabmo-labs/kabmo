/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Where a word-completion ghost may appear, and what accepting it writes.
 *
 * omp's `predict_word` answers for the prose word ending at a UTF-16 cursor,
 * and only when the cursor sits at the end of a line (`wordQueryAt` returns
 * undefined otherwise). Keeping that rule here means a caret moved into the
 * middle of a sentence does not ask the prediction daemon about prose it would
 * never complete.
 */

/** Whether `cursor` is a position omp would answer a word prediction for. */
export function canPredictWord(text: string, cursor: number): boolean {
  if (!text || cursor <= 0 || cursor > text.length) return false;
  return cursor === text.length || text[cursor] === '\n';
}

/** The draft with `suffix` written at the caret, and the caret after it. */
export function insertWordSuffix(
  text: string,
  cursor: number,
  suffix: string,
): { value: string; caret: number } {
  const at = Math.max(0, Math.min(cursor, text.length));
  return {
    value: `${text.slice(0, at)}${suffix}${text.slice(at)}`,
    caret: at + suffix.length,
  };
}

/** Characters that replace a provisional space rather than follow it. */
const PROVISIONAL_ABSORBERS = /^[-.,;:!?)\]}\n]$/;

/**
 * Settle the space a Tab acceptance added against the next typed character.
 *
 * The TUI inserts `word ` on Tab, then lets a following space or punctuation
 * take the space's place; without that, `word ` + `.` became `word .` and a
 * second space doubled it. `spaceAt` is the caret just after the provisional
 * space. A multi-character edit is left alone: only one typed character can be
 * the space's neighbour.
 */
export function absorbProvisionalSpace(
  previous: string,
  next: string,
  spaceAt: number | null,
): { value: string; caret: number } | null {
  if (spaceAt === null || spaceAt <= 0 || spaceAt > previous.length) return null;
  if (previous[spaceAt - 1] !== ' ') return null;
  if (next.length !== previous.length + 1) return null;
  if (next.slice(0, spaceAt) !== previous.slice(0, spaceAt)) return null;
  if (next.slice(spaceAt + 1) !== previous.slice(spaceAt)) return null;
  const typed = next[spaceAt];
  if (typed === undefined) return null;
  if (typed === ' ') {
    return {
      value: `${previous.slice(0, spaceAt - 1)} ${previous.slice(spaceAt)}`,
      caret: spaceAt,
    };
  }
  if (!PROVISIONAL_ABSORBERS.test(typed)) return null;
  return {
    value: `${previous.slice(0, spaceAt - 1)}${typed}${previous.slice(spaceAt)}`,
    caret: spaceAt,
  };
}
