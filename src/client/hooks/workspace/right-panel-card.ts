/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The right column's card geometry, split out of `WorkspacePanels` so the
 * JSX file stays under the line ceiling.
 *
 * The rail lives INSIDE the panel's floating card. That makes three facts one
 * decision — the panel's width when it is closed (the rail is the way back, so
 * it is not zero), the chrome width the view floor must reserve before the
 * widths are resolved, and whether the rail exists at all — and a second copy
 * of the 44px would let the card clip the rail it is sized for.
 */

import { FLOATING_CARD_INSET_PX } from '@/shared/lib/workspace/floating-chrome';
import type { PanelNavStyle } from '@/shared/lib/workspace/panel-nav';
import { RAIL_ONLY_PANEL_WIDTH_PX } from '@/client/hooks/workspace/panel-rail';

/** Pixels the right panel's outer box spends on the rail and its card gutters. */
export function rightPanelChromeWidth(nav: PanelNavStyle): number {
  return nav === 'rail' ? RAIL_ONLY_PANEL_WIDTH_PX : FLOATING_CARD_INSET_PX;
}

export interface RightPanelCard {
  /** The rail is on screen. A closed column keeps it: it is the way back. */
  railVisible: boolean;
  width: number;
  minWidth: number;
  maxWidth: number | undefined;
}

export function resolveRightPanelCard(args: {
  nav: PanelNavStyle;
  sideShown: boolean;
  suppressed: boolean;
  shown: boolean;
  width: number;
  minWidth: number;
  maxWidth: number | undefined;
  /**
   * The width the preview needs, or `null` when nothing is previewed. A preview
   * draws the body beside the rail without opening the column; the persisted
   * flags and the separator are untouched.
   */
  previewWidth?: number | null;
}): RightPanelCard {
  const railVisible = args.sideShown && !args.suppressed && args.nav === 'rail';
  // The navbar's side toggle takes the rail with it, so a hidden side is
  // previewed from the window edge too. A rail column keeps the rail as its
  // floor; a rail-less one grows from zero. A refused panel previews nothing.
  if (!args.suppressed && !args.shown && args.previewWidth != null) {
    const floor = railVisible ? RAIL_ONLY_PANEL_WIDTH_PX : 0;
    const width = Math.max(floor, args.previewWidth);
    return {
      railVisible,
      width,
      minWidth: floor,
      maxWidth: width,
    };
  }
  const width = args.shown ? args.width : railVisible ? RAIL_ONLY_PANEL_WIDTH_PX : 0;
  return {
    railVisible,
    width,
    minWidth: args.shown ? args.minWidth : width,
    maxWidth: args.shown ? args.maxWidth : width,
  };
}
