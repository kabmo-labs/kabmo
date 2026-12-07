/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Width defaults for a plugin-contributed panel.
 *
 * A plugin declares `minWidth` / `defaultFraction`, but neither is trusted
 * alone: a registration can omit them or name a value that makes a panel
 * unusable (a 40px floor clips every toolbar), so Kabmo's slot defaults are
 * the floor under a declared value. The share is the built-in views' own, so
 * a plugin beside the editor asks the pair for the same total they do.
 */

import { DEFAULT_RIGHT_PANEL_FRACTION } from '@/shared/lib/workspace/right-panels';
import { isPanelId } from '@/shared/lib/workspace/panel-ids';
import type { PanelWidth, PanelWidths } from '@/shared/lib/workspace/panel-widths';

/** Floor for a plugin panel: below this its own toolbar wraps into noise. */
export const MIN_PLUGIN_PANEL_WIDTH = 240;
const DEFAULT_PLUGIN_PANEL_WIDTH = 560;

/**
 * Resolve a plugin panel's slot defaults, with a floor under whatever the
 * plugin declared. The fraction is the built-in views' own share rather than
 * the editor's: 0.4 plus the editor's 0.4 asked the pair for 0.8 against the
 * 0.7 total, and the cap always took the plugin back down to its floor.
 */
export function resolvePluginPanelWidths(panel: {
  minWidth?: number;
  defaultFraction?: number;
}): { min: number; fraction: number; px: number } {
  return {
    min: Math.max(MIN_PLUGIN_PANEL_WIDTH, Math.round(panel.minWidth ?? MIN_PLUGIN_PANEL_WIDTH)),
    fraction: Math.min(0.9, Math.max(0.2, panel.defaultFraction ?? DEFAULT_RIGHT_PANEL_FRACTION)),
    px: DEFAULT_PLUGIN_PANEL_WIDTH,
  };
}

/**
 * Fold a freshly measured patch over the stored widths (one level deep for
 * `right`, and within a slot for its two units — a fraction patch must not
 * discard the px fallback it was derived from).
 *
 * A retired `left` slot is DROPPED rather than carried: a blob written while the
 * sidebar still lived in this map has one, and keeping it would leave a second
 * answer for a width that now has one home (`sidebar-width.ts`). `current` is
 * read from `session_ui_state`, so its type is the current `PanelWidths` while
 * its runtime value can still be the older shape.
 */
export function mergePanelWidths(current: PanelWidths, patch: PanelWidths): PanelWidths {
  // Declared as an intersection, not a cast: a persisted blob written before
  // the cutover still carries `left`, so the runtime shape is wider than
  // `PanelWidths` even though the read is typed as it.
  const next: PanelWidths & { left?: unknown } = { ...current, ...patch };
  delete next.left;
  if (patch.right) {
    const right: Record<string, PanelWidth> = { ...current.right };
    for (const [view, value] of Object.entries(patch.right)) {
      if (!isPanelId(view) || !value) continue;
      right[view] = { ...current.right?.[view], ...value };
    }
    next.right = right;
  }
  for (const key of ['editor', 'diff'] as const) {
    if (patch[key]) next[key] = { ...current[key], ...patch[key] };
  }
  return next;
}
