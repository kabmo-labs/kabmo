/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The right column's hover preview, rail or edge.
 *
 * A closed column is one of two surfaces: the rail card (marks preview their own
 * view, the rest previews the current one), or zero width when the navbar puts
 * the whole side away — then the window edge is the only target left
 * (`edge-reveal`). Both go through `usePanelPeek`, and nothing persisted moves:
 * the side's stored `hidden` flag is untouched, so leaving the card returns the
 * chat to full width.
 *
 * `useRightPanelPeekSettled` is separate because the answer to "did the
 * preview fit?" only exists after the width solver has run. A peek naming a
 * view that is gone, or one the group has no room for, would otherwise sit in
 * state forever and swallow the next intent.
 */
import { useEffect } from 'preact/hooks';
import type { PanelNavStyle } from '@/shared/lib/workspace/panel-nav';
import { EDGE_PEEK_TIMING, useEdgeReveal } from '@/client/hooks/workspace/edge-reveal';
import { RAIL_ONLY_PANEL_WIDTH_PX } from '@/client/hooks/workspace/panel-rail';
import { usePanelPeek, type PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';

export interface RightPanelPeekArgs {
  /** The view the column would draw, after resolving the stored selection. */
  view: string;
  /** The column is open; a preview must not survive it. */
  open: boolean;
  /** The whole side is on screen; false means the rail went with it. */
  sideShown: boolean;
  /** The side is in its close motion; the edge belongs to the motion. */
  leaving: boolean;
  nav: PanelNavStyle;
}

export function useRightPanelPeek({ view, open, sideShown, leaving, nav }: RightPanelPeekArgs): PanelPeekHandle {
  // Any closed column can be hovered. A rail card is its own 51px surface; a
  // tab-style column or a side hidden whole is zero width, so the window edge
  // (the chat's scrollbar edge on this side) is the only target.
  const edge = !open && !leaving;
  const railSurface = edge && sideShown && nav === 'rail';
  const peek = usePanelPeek({
    dismissed: open,
    ...(edge && !railSurface ? EDGE_PEEK_TIMING : {}),
  });
  useEdgeReveal({
    side: 'right',
    enabled: edge,
    view,
    peek,
    ...(railSurface
      ? {
          widthPx: RAIL_ONLY_PANEL_WIDTH_PX,
          cardSelector: '[data-float-card="right"]',
          ignoreSelector: '[data-panel-row]',
        }
      : {}),
  });
  return peek;
}

/** Drop a peek the geometry could not draw, so the next hover can ask again. */
export function useRightPanelPeekSettled(peek: PanelPeekHandle, open: boolean, previewShown: boolean): void {
  const { peek: state, clear } = peek;
  useEffect(() => {
    if (state !== null && !open && !previewShown) clear();
  }, [clear, open, previewShown, state]);
}
