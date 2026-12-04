/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The single writer for the width a native shell's own window controls occupy
 * over the page's LEFT edge.
 *
 * A flat header can run under those controls because only its CONTENT has to
 * clear them (`titlebarInsetLeft` pads it). A floating chrome CARD cannot: its
 * paper and 1px border would be painted behind the buttons, so the card itself
 * has to start where the controls end. That is geometry the stylesheet owns —
 * the chrome style can change without a re-render, and `floating.css` is the
 * only consumer — so the width reaches CSS as ONE document-level property
 * instead of an inline style per call site.
 *
 * Written at boot, before the first render, like every other chrome attribute:
 * a floating install must not paint one frame with the card under the lights.
 */

import { shellTrafficInsetLeft } from '@/client/lib/desktop/titlebar';

/** Document property `floating.css` reads to offset the app-name card. */
export const TITLEBAR_INSET_LEFT_VAR = '--titlebar-inset-left';

/** Point the document at the shell's left inset. Idempotent. */
export function applyTitlebarInset(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty(TITLEBAR_INSET_LEFT_VAR, shellTrafficInsetLeft());
}
