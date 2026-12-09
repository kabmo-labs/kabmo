/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rail's two shared facts: how wide a column is when only its rail is left
 * on screen, and what a click on a rail button means.
 *
 * The right column has had both since the rail moved inside the panel card: a
 * closed column kept the rail as the way back (`resolveRightPanelCard`), and a
 * click on the ACTIVE mark collapsed the column. The left dock places its rail
 * in the same kind of card, so it reads the same numbers and the same rule
 * instead of spelling a second copy that can drift.
 */

import { ACTIVITY_BAR_WIDTH_PX } from '@/client/lib/ui/control-plate';
import { FLOATING_CARD_INSET_PX } from '@/shared/lib/workspace/floating-chrome';

/**
 * Width of a panel column collapsed to its rail.
 *
 * The rail is drawn INSIDE the floating card, so the panel's outer box is the
 * rail plus the card's gutters and borders (`floating.css` states the same
 * arithmetic as `--float-gutter`). A column sized to the rail alone would clip
 * the card around it.
 */
export const RAIL_ONLY_PANEL_WIDTH_PX = ACTIVITY_BAR_WIDTH_PX + FLOATING_CARD_INSET_PX;

/** What a click on a view's rail button does. */
export type RailClick = 'collapse' | 'select';

/**
 * The rail's toggle rule: clicking the view that is already on screen AND open
 * collapses the column; every other click selects a view. Selecting a view
 * while the column is closed is an OPEN, which the caller performs for `select`
 * as well — `open` only decides whether the active mark toggles.
 */
export function resolveRailClick(args: {
  panel: string;
  activePanel: string;
  open: boolean;
}): RailClick {
  return args.open && args.panel === args.activePanel ? 'collapse' : 'select';
}

export interface LeftPanelCard {
  /** Closed to its rail rather than to zero, so the way back stays on screen. */
  railOnly: boolean;
  collapsed: boolean;
  width: number;
  minWidth: number;
  maxWidth: number;
}

/**
 * The left column's geometry for the two closed states.
 *
 * A closed RAIL column is not collapsed: it keeps the rail at `RAIL_ONLY_...`
 * so the mark that closed it can open it again. A closed column with no rail
 * (the default), or with the tab strip, collapses to zero the way it always
 * has. Open, the remembered width and its view-dependent floor apply unchanged.
 * A hover preview takes the view's width without opening the column, so the
 * chat (and its header) gives way exactly as it would for a real open.
 */
export function resolveLeftPanelCard(args: {
  open: boolean;
  railMode: boolean;
  width: number;
  minWidth: number;
  maxWidth: number;
  /**
   * The width the column would take if its preview were the real thing, or
   * `null` when nothing is previewed. A preview opens the BODY without opening
   * the column: nothing persisted moves, and leaving the card returns to the
   * rail (or to nothing).
   */
  previewWidth?: number | null;
}): LeftPanelCard {
  const railOnly = !args.open && args.railMode;
  if (!args.open && args.previewWidth != null) {
    const floor = args.railMode ? RAIL_ONLY_PANEL_WIDTH_PX : 0;
    const width = Math.max(floor, args.previewWidth);
    return {
      railOnly: false,
      collapsed: false,
      width,
      // The floor stays the rail when there is one so the card can shrink back
      // the moment the pointer leaves; the preview itself is not resizable.
      minWidth: floor,
      maxWidth: width,
    };
  }
  if (railOnly) {
    return {
      railOnly,
      collapsed: false,
      width: RAIL_ONLY_PANEL_WIDTH_PX,
      minWidth: RAIL_ONLY_PANEL_WIDTH_PX,
      maxWidth: RAIL_ONLY_PANEL_WIDTH_PX,
    };
  }
  return {
    railOnly,
    collapsed: !args.open,
    width: args.width,
    minWidth: args.minWidth,
    maxWidth: args.maxWidth,
  };
}
