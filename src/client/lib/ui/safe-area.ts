/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The bottom safe area every phone surface keeps clear.
 *
 * The value is defined once in `tailwind.css` as
 * `max(env(safe-area-inset-bottom, 0px), var(--kabmo-inset-bottom, 0px))`:
 * `env()` is the browser's answer, and `--kabmo-inset-bottom` is the Android
 * shell's, because WebViews before 136 report the navigation bar as 0 even
 * while Android 15 draws the page edge-to-edge behind it.
 *
 * A `max`, not a sum: on a WebView that reports both, the two sources describe
 * the SAME bar, and adding them would double the pad.
 */
export const SAFE_BOTTOM = 'var(--kabmo-safe-bottom)';

/** The inset with a surface's own floor, for an inline `padding-bottom`. */
export function safeBottom(min: string): string {
  return `max(${min}, ${SAFE_BOTTOM})`;
}
