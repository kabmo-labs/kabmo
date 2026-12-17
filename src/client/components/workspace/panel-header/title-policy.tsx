/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What a view's header still has to say when the COLUMN already names the view.
 *
 * Under the rail the panel's header is the only place its identity appears, so
 * it carries a title (`Todos`, `Usage`, `Search`). Under the tab strip the chip
 * is that title — and a header drawn beneath it repeated the same word in a
 * second row, which is what the first tab-style render looked like: a strip, a
 * blank-looking band, then the body.
 *
 * **The header is not removed, and that distinction is the point.** Every
 * built-in view's header also carries something the chip cannot: the repo
 * picker (Files, WIKI, Search, GIT, Terminal), a live progress line
 * (`3/8 · 38%`), a timestamp (`Updated …`), a provider badge, the refresh
 * control, the search options menu. Deleting the row would delete those, so
 * the strip's presence suppresses only the TITLE; the row keeps its height and
 * its controls. `Todos` and `Plan` were once misclassified as title-only here,
 * which hid their refresh controls in the desktop tab strip.
 */

import type { ReactNode } from 'preact/compat';

/**
 * Whether a header that IS drawn should still state the view's name.
 *
 * Under the rail: yes, always. Under the strip: no — the chip already names
 * the view, and the header row's remaining contents are its facts/controls.
 */
export function showsPanelTitle(tabsMode: boolean): boolean {
  return !tabsMode;
}

/**
 * The one heading a view header draws, so the tab rule lives in one place.
 *
 * Renders `null` when the column already names the view; a caller spreads it
 * into its own slot, and an empty result leaves the row's other controls alone.
 */
export function PanelHeading({
  tabsMode,
  children,
}: {
  tabsMode: boolean;
  children: ReactNode;
}) {
  if (!showsPanelTitle(tabsMode)) return null;
  return <>{children}</>;
}
