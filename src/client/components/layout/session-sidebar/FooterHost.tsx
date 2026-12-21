/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Where the sidebar footer lives, and what it is when the column is collapsed.
 *
 * The footer used to be `hidden` with the dock, so collapsing the left column
 * took Settings, the shortcut sheet and About off screen entirely. It is now a
 * surface of its own in that state: a 44px dock card at the column's bottom,
 * showing the same Settings mark. Hovering (or focusing) it unfolds the FULL
 * strip — and nothing else: the dock body stays collapsed, so the footer is a
 * peek, not an open of the column.
 *
 * Three details are load-bearing:
 *
 * - **The dock is `position: fixed`, never in the column's flow.** It is
 *   rendered inside the panel (that is where the footer belongs structurally),
 *   and a fixed child of a `position: relative` panel is still placed against
 *   the viewport — the panel's `overflow: hidden` cannot clip it, because the
 *   panel is not its containing block. No ancestor of this card applies a
 *   filter, transform or `contain`, which is what would turn the dock into a
 *   card the width of the collapsed panel (the failure the composer note in
 *   AGENTS.md records). No portal is needed, and a portal would only take the
 *   card out of the column's stacking order.
 * - **The dock expands where it sits.** It is anchored at the column's bottom
 *   edge and grows to the RIGHT (the panel grows left-to-right), so the pointer
 *   never leaves the card during the unfold and the hover cannot flicker. A
 *   height change would drop the pointer out from under itself; the height is a
 *   constant 40px in both faces.
 * - **Focus is a hover too.** A keyboard reader tabs to the Settings mark and
 *   the strip unfolds, which is where the other controls are. Leaving the card
 *   (focus or pointer) folds it back.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { RAIL_ONLY_PANEL_WIDTH_PX } from '@/client/hooks/workspace/panel-rail';
import { useChromeStyle } from '@/client/hooks/ui/chrome-style';
import { SessionSidebarFooter, type SessionSidebarFooterProps } from '@/client/components/layout/session-sidebar/Footer';
import { FLOATING_GUTTER_PX } from '@/shared/lib/workspace/floating-chrome';

/** How long the pointer must rest on the dock before it unfolds. */
export const FOOTER_DOCK_OPEN_DELAY_MS = 100;

/** How long the pointer may leave before the dock folds back. */
export const FOOTER_DOCK_CLOSE_DELAY_MS = 150;

/** The dock's height, in px — the open strip's `h-10`. */
const DOCK_HEIGHT_PX = 40;

export type FooterHostMode = 'strip' | 'dock' | 'hidden';

export interface FooterHostProps extends SessionSidebarFooterProps {
  /** Draw the strip in the column's card, the standalone dock, or nothing. */
  mode: FooterHostMode;
  /** The column's rendered width: what the dock unfolds to. */
  width: number;
}

export function FooterHost({ mode, width, ...footerProps }: FooterHostProps) {
  const floating = useChromeStyle() === 'floating';
  const [expanded, setExpanded] = useState(false);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearOpen = () => {
    if (openTimer.current === null) return;
    clearTimeout(openTimer.current);
    openTimer.current = null;
  };
  const clearClose = () => {
    if (closeTimer.current === null) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };

  useEffect(
    () => () => {
      clearOpen();
      clearClose();
    },
    [],
  );

  if (mode === 'hidden') return null;

  if (mode === 'strip') {
    return (
      <div data-float-card="footer" className="shrink-0">
        <SessionSidebarFooter {...footerProps} />
      </div>
    );
  }

  const inset = floating ? FLOATING_GUTTER_PX : 0;
  // The collapsed card is exactly the rail's card, so the two read as one
  // column; the unfolded width is the footer's own card in the open column.
  const collapsedWidth = floating
    ? RAIL_ONLY_PANEL_WIDTH_PX - FLOATING_GUTTER_PX
    : RAIL_ONLY_PANEL_WIDTH_PX;
  const unfoldedWidth = Math.max(collapsedWidth, width - inset);

  const unfold = () => {
    clearClose();
    if (openTimer.current !== null || expanded) return;
    openTimer.current = setTimeout(() => {
      openTimer.current = null;
      setExpanded(true);
    }, FOOTER_DOCK_OPEN_DELAY_MS);
  };

  const fold = () => {
    clearOpen();
    if (closeTimer.current !== null) return;
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setExpanded(false);
    }, FOOTER_DOCK_CLOSE_DELAY_MS);
  };

  return (
    <>
      {/* The dock is out of flow, so the column cannot see it: this spacer is
          what keeps the rail card ABOVE the footer instead of running behind
          it. It is the dock's own height plus the gutter the open column leaves
          between the two cards, so the collapsed column has the same gap. */}
      <div
        aria-hidden="true"
        data-footer-dock-spacer=""
        className="shrink-0"
        style={{ height: `${DOCK_HEIGHT_PX + inset}px` }}
      />
      <div
        data-float-card="footer"
        data-footer-dock=""
        // The SAME surface treatment as the column's own card (`LeftColumn`'s
        // `glass-chrome bg-paper`): the floating chrome's border/radius/shadow
        // come from `[data-float-card]` in `floating.css`, and classic paints
        // none, exactly like the dock it sits under.
        // `z-40`, not `z-30`: the composer card is `relative z-30` and the chat
        // column comes AFTER the left column in the tree, so an equal index let
        // the composer paint over the unfolded dock. Modals start at `z-50`, so
        // 40 is the one band between the composer and a dialog.
        className="fixed z-40 overflow-hidden glass-chrome bg-paper"
        style={{
          left: `${inset}px`,
          bottom: `${inset}px`,
          width: `${expanded ? unfoldedWidth : collapsedWidth}px`,
          // The strip may wrap to a second row at a narrow width. An expanded
          // dock lets its content set the height; the collapsed face stays the
          // 40px rail card this spacer reserves.
          height: expanded ? 'auto' : `${DOCK_HEIGHT_PX}px`,
          minHeight: `${DOCK_HEIGHT_PX}px`,
          margin: 0,
          transition: 'width 160ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onPointerEnter={unfold}
        onPointerLeave={fold}
        onFocusIn={() => {
          clearClose();
          setExpanded(true);
        }}
        onFocusOut={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) fold();
        }}
      >
        <SessionSidebarFooter {...footerProps} compact={!expanded} />
      </div>
    </>
  );
}
