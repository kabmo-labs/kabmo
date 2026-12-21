/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The window edge — and a closed rail's non-mark surface — as a hover target.
 *
 * A column hidden WHOLE has no marks left, so its window edge is the trigger.
 * A closed column that still shows its rail keeps a 51px card at that edge:
 * the card's chrome and empty tail count too, because that surface is what a
 * reader sees and aims at; the marks keep their own per-view preview and are
 * excluded (`ignoreSelector`) so clicking the active mark cannot be undone by
 * its own hover.
 *
 * It reads coordinates from ONE document `pointermove`, not from an invisible
 * overlay: an overlay at the right edge sits exactly where the chat's
 * scrollbar is, and `pointer-events` that accepts hover also swallows the
 * scrollbar's own drag. Reading `clientX` blocks nothing.
 *
 * The edge widths are deliberately asymmetric. The left edge is free; the
 * right edge carries that scrollbar, so its narrow zone is smaller. An 8px
 * target at a screen edge is effectively unbounded in Fitts' sense (the
 * pointer cannot overshoot past the window), so the dwell time, not the width,
 * is what filters an accidental sweep.
 *
 * A held button is a drag or a scrollbar grab, never a hover; a touch pointer
 * would open a panel before its tap lands. The top inset keeps the titlebar,
 * window controls and the first control row out of the zone.
 */
import { useEffect, useRef } from 'preact/hooks';
import type { PanelNavSide } from '@/shared/lib/workspace/panel-nav';
import type { PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';
import { useTouchDevice } from '@/client/hooks/ui/touch-device';

/** How far from each window edge a pointer counts as a reveal intent. */
export const EDGE_REVEAL_WIDTH_PX: Record<PanelNavSide, number> = { left: 8, right: 6 };

/** The titlebar/controls row a pointer must clear before the edge counts. */
export const EDGE_REVEAL_TOP_INSET_PX = 48;

/**
 * The dwell and grace for a hidden column's edge.
 *
 * Longer than a rail mark's 160/120ms: the edge is crossed on the way to
 * everything else, and an 8px strip gives the pointer less commitment than a
 * 44px rail does.
 */
export const EDGE_OPEN_DELAY_MS = 200;
export const EDGE_CLOSE_DELAY_MS = 150;

/** The overrides every edge-reveal peek passes to `usePanelPeek`. */
export const EDGE_PEEK_TIMING = { openDelayMs: EDGE_OPEN_DELAY_MS, closeDelayMs: EDGE_CLOSE_DELAY_MS } as const;

export interface EdgeRevealOptions {
  side: PanelNavSide;
  /** The column is hidden whole; a visible column owns the pointer already. */
  enabled: boolean;
  /** The view a hover should draw; `null` means there is nothing to reveal. */
  view: string | null;
  peek: PanelPeekHandle;
  /** Overridable for tests; see `EDGE_REVEAL_WIDTH_PX`. */
  widthPx?: number;
  /**
   * A closed column that still shows its rail: past the raw edge, only a
   * pointer over this element counts, so the title row and footer beside the
   * rail are not targets.
   */
  cardSelector?: string;
  /**
   * Elements whose own control owns the preview: the rail's marks change the
   * view, and stealing their pointer here would fight that (and reopen a
   * column the active mark just collapsed).
   */
  ignoreSelector?: string;
}

export function useEdgeReveal({
  side,
  enabled,
  view,
  peek,
  widthPx = EDGE_REVEAL_WIDTH_PX[side],
  cardSelector,
  ignoreSelector,
}: EdgeRevealOptions): void {
  const touch = useTouchDevice();
  // The listener is attached once per enabled state; its closure reads the
  // latest handle and view instead of re-attaching on every render.
  const latest = useRef({ view, peek });
  latest.current = { view, peek };

  useEffect(() => {
    const win = globalThis.window;
    const doc = globalThis.document;
    if (!enabled || touch || view === null) return;

    let inside = false;
    const matches = (event: PointerEvent, selector: string): boolean => {
      const target = event.target;
      return target instanceof Element && target.closest(selector) !== null;
    };
    const within = (event: PointerEvent): boolean => {
      if (event.pointerType === 'touch') return false;
      if (event.clientY < EDGE_REVEAL_TOP_INSET_PX) return false;
      const offset = side === 'left' ? event.clientX : window.innerWidth - event.clientX;
      if (offset < 0 || offset > widthPx) return false;
      // The raw edge always counts. A wider target (a visible rail) needs the
      // pointer to be on the card once it is past that raw edge.
      if (cardSelector !== undefined && offset > EDGE_REVEAL_WIDTH_PX[side] && !matches(event, cardSelector)) return false;
      return true;
    };
    /** The pointer is over the column's own card, not the content beside it. */
    const overCard = (event: PointerEvent): boolean => matches(event, `[data-float-card="${side}"]`);

    const onMove = (event: PointerEvent) => {
      const current = latest.current.peek;
      // A drag, a text selection or a scrollbar grab owns the pointer.
      if (event.buttons !== 0) {
        if (!inside) return;
        inside = false;
        current.clear();
        return;
      }
      if (ignoreSelector !== undefined && matches(event, ignoreSelector)) {
        // The mark's own hover preview is the answer here.
        if (!inside) return;
        inside = false;
        current.cancelIntent();
        return;
      }
      const now = within(event);
      if (now === inside) {
        // A click inside the preview can re-render the surface without the
        // card's `pointerleave` firing; a move outside it is still the pointer
        // leaving, so close even when the zone state did not change.
        if (now) current.hold();
        else if (current.peek !== null && !overCard(event)) current.release(side);
        return;
      }
      inside = now;
      if (!now) {
        // Leaving the zone is not leaving the column when the pointer stepped
        // into the previewed card; the card's own handler closes it there.
        if (overCard(event)) current.hold();
        else current.release(side);
        return;
      }
      const target = latest.current.view;
      if (target !== null) current.intent(side, target);
    };

    /**
     * A click or a lost window ends the gesture. A pending preview is dropped;
     * an open one is cleared, because the pointer that asked for it is gone
     * (or is now dragging the scrollbar it sat on).
     */
    const cancel = () => {
      if (!inside) return;
      inside = false;
      const current = latest.current.peek;
      if (current.peek !== null) current.clear();
      else current.cancelIntent();
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', cancel, { passive: true });
    window.addEventListener('blur', cancel);
    window.addEventListener('pointerleave', cancel);
    return () => {
      doc.removeEventListener('pointermove', onMove);
      doc.removeEventListener('pointerdown', cancel);
      win.removeEventListener('blur', cancel);
      win.removeEventListener('pointerleave', cancel);
    };
  }, [cardSelector, enabled, ignoreSelector, side, touch, view, widthPx]);
}
