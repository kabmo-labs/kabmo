/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * How many sessions one workspace lists before its reveal control.
 *
 * The list is windowed for height, so a workspace with hundreds of chats must
 * not draw all of them on first paint. The window used to be a constant five;
 * it is a preference now because the useful count depends on the display and on
 * how the user reads the list. It is deliberately a COUNT only — which sessions
 * fill the window is the sort's answer (`omp_sidebar_sort`), never a second
 * choice on this control.
 *
 * Every read is clamped, so a value from a hand-edited row, another build, or
 * an empty number field cannot make the list draw zero rows or a wall of them.
 */

export const DEFAULT_SESSION_LIST_LIMIT = 5;

export const MIN_SESSION_LIST_LIMIT = 1;

export const MAX_SESSION_LIST_LIMIT = 100;

/** A stored count within the range the sidebar can draw. */
export function resolveSessionListLimit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_SESSION_LIST_LIMIT;
  }
  return Math.min(MAX_SESSION_LIST_LIMIT, Math.max(MIN_SESSION_LIST_LIMIT, Math.round(value)));
}
