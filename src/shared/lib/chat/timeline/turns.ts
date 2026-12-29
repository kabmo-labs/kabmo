/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The jump rail's one shared fact: it lists user turns of the FULL session
 * (`/api/chat/:id/turns`) and from the mounted window, and both build the same
 * tooltip preview, so the truncation length is shared rather than duplicated.
 *
 * The turn-matching rules (`userTurnsRelate`, `isRawComposerInput`) live in
 * `@kabmo-labs/kabmo-omp/session-runtime/merge-stored`, next to the merge that
 * needs them; the rewind endpoint reads them from there.
 */

/** Longest prompt excerpt a rail tooltip renders. */
export const TURN_PREVIEW_CHARS = 220;
