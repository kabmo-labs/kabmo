/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The held-down treatment for a toggle button.
 *
 * A toggle that only changes its glyph colour reads as hover, not as state.
 * The pressed look is a darker fill, an inset ring and an inner shadow so a
 * selected control still reads as selected after the pointer leaves it. Shared
 * because the folder workspace button exists in three headers and must not look
 * like three different controls.
 */
export const PRESSED_TOGGLE_CLASS = 'bg-ink/15 text-ink shadow-inner ring-1 ring-inset ring-ink/20';
