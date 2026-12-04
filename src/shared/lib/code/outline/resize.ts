/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Files panel's outline is a vertically resizable pane.
 *
 * The section used to cap its list at a constant (`max-h-48`): a file with ten
 * declarations and one with the 500-row window got the same 12rem, and the
 * reader could not trade tree space for outline space. The height is now a
 * per-session value the reader drags, with bounds that keep the tree usable.
 *
 * The ceiling is derived from the PANEL, not the viewport: the outline lives
 * inside a column that also holds a toolbar, its own header and the file tree,
 * and a window-relative maximum would describe space this pane does not have.
 * `OUTLINE_PANEL_RESERVE` is the chrome plus a minimum tree; past it the drag
 * stops instead of squeezing the tree to nothing.
 *
 * Pure numbers so the drag, the keyboard step and the stored-value repair all
 * clamp through the same function — a resize that stores 2 px must not render
 * a 2 px pane after a reload, and a drag in a short panel must not reopen
 * taller than the panel.
 */

/** The height a session starts with, in px: ten visible rows at 11px. */
export const OUTLINE_DEFAULT_HEIGHT = 240;

/** Below this the list is a peek, not a map. */
export const OUTLINE_MIN_HEIGHT = 96;

/** An outline taller than this is a second editor, not a section. */
export const OUTLINE_MAX_HEIGHT = 640;

/**
 * Space the rest of the Files panel keeps: the toolbar, the section's own
 * header and padding, and a tree tall enough to still be a tree.
 */
export const OUTLINE_PANEL_RESERVE = 200;

/** One arrow key's step: enough to feel like a resize, small enough to aim. */
export const OUTLINE_KEYBOARD_STEP = 32;

/**
 * The tallest body the panel can hold. A panel that has not been measured yet
 * reports 0 (happy-dom, first render); that falls back to the absolute
 * maximum instead of collapsing the pane to its floor.
 */
export function outlineHeightCeiling(panelHeight: number): number {
  const panel = Number.isFinite(panelHeight) && panelHeight > 0
    ? panelHeight
    : OUTLINE_MAX_HEIGHT + OUTLINE_PANEL_RESERVE;
  return Math.max(
    OUTLINE_MIN_HEIGHT,
    Math.min(OUTLINE_MAX_HEIGHT, Math.round(panel - OUTLINE_PANEL_RESERVE)),
  );
}

/**
 * A legal body height. Unknown values (a slot written by an older build, a
 * cancelled gesture) become the default rather than `NaN` in a style.
 */
export function clampOutlineHeight(value: number, ceiling = OUTLINE_MAX_HEIGHT): number {
  const max = Math.max(OUTLINE_MIN_HEIGHT, Math.min(OUTLINE_MAX_HEIGHT, ceiling));
  if (!Number.isFinite(value)) return Math.min(OUTLINE_DEFAULT_HEIGHT, max);
  return Math.min(max, Math.max(OUTLINE_MIN_HEIGHT, Math.round(value)));
}
