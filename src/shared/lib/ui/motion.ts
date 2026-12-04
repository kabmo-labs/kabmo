/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The app's open/close motion, as numbers stated once.
 *
 * A panel and the overlay inside it used to state their own durations (200ms in
 * the resizer, 150/200ms in dialog class names, 180ms in the toast policy), and
 * a surface that changed one without the other read as a two-step animation.
 * The CSS counterpart lives in `src/client/tailwind.css`; `motion.test.ts` keeps
 * the two equal.
 *
 * The easing is the panel's own: fast out of the gate, settling at the end. It
 * is also what makes a width transition read as a deliberate slide instead of
 * a linear shrink.
 */
export const PANEL_TRANSITION_MS = 200;

/** Width transition easing. Kept as one string so the panel and the CSS agree. */
export const PANEL_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Overlay enter and exit. Shorter than the panel on purpose: a menu or dialog
 * that takes as long as a column slide feels stuck behind the click.
 */
export const OVERLAY_ENTER_MS = 160;
export const OVERLAY_EXIT_MS = 160;
