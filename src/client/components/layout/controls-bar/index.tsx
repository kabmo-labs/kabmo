/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The controls bar: context and plugin readouts, reload, sign-out, the right
 * side's toggle and the shell's page-drawn window controls.
 *
 * It spans the RIGHT panel's width (`data-float-bar="controls"`) and is its own
 * card, separate from the session title. The card has two edges, so the cluster
 * spends them: readouts and selectors lead on the LEFT (context, plugin slots,
 * install) and page actions trail on the RIGHT (the server selector, reload,
 * sign out, the right-side toggle, the page's window controls). The bar is a
 * drag handle; the cluster inside it says `titlebar-no-drag` (on its own root),
 * because `app-region` inherits and a drag handle would swallow every click.
 */

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TargetedMouseEvent } from 'preact';
import { HeaderControls } from '@/client/components/common/header-controls';
import { VisibilityMenu, type MenuAnchor } from '@/client/components/layout/VisibilityMenu';
import { useHeaderEntries } from '@/client/components/common/header-panel-buttons/entries';
import { navbarControlItems, useNavbarControls } from '@/client/hooks/ui/navbar-controls';
import { usePrefersReducedMotion } from '@/client/hooks/ui/media-query';
import { dragRegionProps, drawsWindowControls } from '@/client/lib/desktop/titlebar';
import { ACTIVITY_BAR_WIDTH_PX, CONTROL_BOX_PX, railAlignedInset } from '@/client/lib/ui/control-plate';
import { PANEL_EASING, PANEL_TRANSITION_MS } from '@/shared/lib/ui/motion';

export function ControlsBar({
  sessionId,
  showRightSide,
  onToggleRightSide,
  pinned = false,
}: {
  sessionId?: string | null;
  showRightSide: boolean;
  onToggleRightSide: () => void;
  /**
   * The side is closing: this bar leaves the shrinking card and becomes a
   * fixed card at the same edge, shrinking only to its OWN content width.
   * Without that it went to zero with the panel and the buttons re-laid out
   * when the title-row copy appeared.
   */
  pinned?: boolean;
}) {
  const { hidden, setHidden } = useNavbarControls();
  // Resolved here ONCE: the row and the menu are two halves of one answer, so
  // a plugin that adds a control adds its menu row in the same render.
  const headerEntries = useHeaderEntries('desktop');
  const [menuAnchor, setMenuAnchor] = useState<MenuAnchor | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // The rail below this bar shares its right edge, so the last control has to
  // be centred on the rail's axis: `(44 - control) / 2`. A flat 4px inset put
  // the right-side toggle's centre 4px left of every rail mark. The caption
  // cluster is 44px wide in a Windows/Linux shell and ends the row there, so
  // that is the width the inset is derived from — same rule the old shared
  // navbar used.
  //
  // No `titlebarPaddingRight` here: a window-controls overlay would sit over
  // this column's rail below just the same, so the alignment anchor is the
  // rail's axis, not the overlay.
  const lastControlPx = drawsWindowControls() ? ACTIVITY_BAR_WIDTH_PX : CONTROL_BOX_PX.desktop;
  const reducedMotion = usePrefersReducedMotion();
  // A shrunken bar (pinned, or the title-row pill) is a card around the
  // cluster, not a right-aligned strip: the left inset must match the right
  // one, or the first button sits against the border while the last has air.
  const compact = pinned || !showRightSide;
  const inset = railAlignedInset(lastControlPx);

  /**
   * Out of the shrinking card for the close motion, but only down to the
   * cluster's own width. The card is fixed at the edge it already had, so the
   * buttons never move; the width travels from the column's width to
   * `max-content` and stops.
   *
   * The slot this bar filled is kept reserved by `RightColumn` (`topBarPinned`),
   * because a fixed element no longer occupies it.
   */
  useLayoutEffect(() => {
    const cancelFrame = globalThis.cancelAnimationFrame?.bind(globalThis);
    const bar = barRef.current;
    if (!bar || !pinned) return;
    const view = bar.ownerDocument.defaultView;
    if (!view) return;
    const rect = bar.getBoundingClientRect();
    const stack = bar.parentElement;
    // The slot the fixed bar leaves behind, measured before `margin: 0`.
    const computed = bar.ownerDocument.defaultView?.getComputedStyle(bar);
    const slotHeight =
      rect.height +
      (Number.parseFloat(computed?.marginTop ?? '0') || 0) +
      (Number.parseFloat(computed?.marginBottom ?? '0') || 0);
    bar.style.position = 'fixed';
    bar.style.left = 'auto';
    bar.style.top = `${rect.top}px`;
    bar.style.right = `${Math.max(0, view.innerWidth - rect.right)}px`;
    bar.style.height = `${rect.height}px`;
    bar.style.boxSizing = 'border-box';
    bar.style.margin = '0';
    bar.style.zIndex = '30';
    // A fixed bar leaves the flow; without this the card below jumps up by the
    // bar's own slot (measured 45px). Padding keeps the same gap it had.
    if (stack) stack.style.paddingTop = `${slotHeight}px`;
    // `max-content` measures the cluster without changing what is painted yet.
    bar.style.width = 'max-content';
    const contentWidth = bar.getBoundingClientRect().width;
    bar.style.width = `${rect.width}px`;
    let frame = 0;
    if (reducedMotion) {
      bar.style.width = `${contentWidth}px`;
    } else {
      bar.style.transition = `width ${PANEL_TRANSITION_MS}ms ${PANEL_EASING}`;
      frame = requestAnimationFrame(() => {
        bar.style.width = `${contentWidth}px`;
      });
    }
    return () => {
      cancelFrame?.(frame);
      bar.style.position = '';
      bar.style.left = '';
      bar.style.top = '';
      bar.style.right = '';
      bar.style.width = '';
      bar.style.height = '';
      bar.style.boxSizing = '';
      bar.style.margin = '';
      bar.style.zIndex = '';
      bar.style.transition = '';
      if (stack) stack.style.paddingTop = '';
    };
  }, [pinned, reducedMotion]);
  const openMenu = (event: TargetedMouseEvent<HTMLElement>) => {
    event.preventDefault();
    const rect = barRef.current?.getBoundingClientRect();
    setMenuAnchor({
      top: rect?.top ?? 0,
      bottom: rect?.bottom ?? 0,
      left: rect?.left ?? event.clientX,
      right: rect?.right ?? event.clientX,
    });
  };

  return (
    <div
      ref={barRef}
      data-float-bar="controls"
      onContextMenu={openMenu}
      className="relative flex h-10 items-center gap-1 titlebar-drag-region select-none"
      {...dragRegionProps()}
      style={{
        paddingRight: inset,
        // Compact, both insets are the rail's so the card frames the cluster
        // symmetrically. Expanded, the left group leads a card that spans the
        // column, so its first control takes the icon box's own rail inset
        // instead of sitting against the border — the caption cluster only
        // decides the RIGHT edge.
        paddingLeft: compact ? inset : railAlignedInset(CONTROL_BOX_PX.desktop),
      }}
    >
      <HeaderControls
        layout="desktop"
        sessionId={sessionId ?? null}
        showRightPanel={showRightSide}
        onToggleRightPanel={onToggleRightSide}
        entries={headerEntries}
        hidden={hidden}
        split
      />

      {menuAnchor ? (
        <VisibilityMenu
          anchor={menuAnchor}
          title="Navbar"
          align="right"
          items={navbarControlItems(headerEntries.inline).map((item) => ({ ...item, removable: true }))}
          hidden={hidden}
          onToggle={setHidden}
          onClose={() => setMenuAnchor(null)}
        />
      ) : null}
    </div>
  );
}
