/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The anchor state one session row's overflow menu hangs off.
 *
 * Split from the menu so the row components import a hook (they do not render
 * the menu) while the menu imports only the types. The two entry paths — the
 * `⋯` button and a right-click on the row — are one handle for the same reason:
 * both must open the same menu at the pointer's edge.
 */

import { useCallback, useState } from 'preact/hooks';
import type { TargetedMouseEvent } from 'preact';

/** Viewport coordinates the menu hangs off, plus which edge it aligns to. */
export interface MenuAnchor {
  top: number;
  right: number;
  bottom: number;
  left: number;
  /**
   * `end` hangs the menu's right edge off the anchor's — what a row's overflow
   * button expects, since it sits at the row's end. `start` puts the menu's
   * left edge at the anchor's, so a context-menu click opens away from the
   * pointer rather than under it.
   */
  align: 'start' | 'end';
}

export interface RowMenuHandle {
  /** Non-null while the menu is open. */
  anchor: MenuAnchor | null;
  /** Open below the clicked element (the `⋯` button). */
  openBelow: (event: TargetedMouseEvent<HTMLElement>) => void;
  /** Open at the pointer (a right-click on the row). */
  openAtCursor: (event: TargetedMouseEvent<HTMLElement>) => void;
  close: () => void;
}

export function useRowMenu(): RowMenuHandle {
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);

  const openBelow = useCallback((event: TargetedMouseEvent<HTMLElement>) => {
    event.preventDefault();
    // The row underneath selects the session on click; opening its menu is not
    // a selection.
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setAnchor({ top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left, align: 'end' });
  }, []);

  const openAtCursor = useCallback((event: TargetedMouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const { clientX, clientY } = event;
    setAnchor({ top: clientY, right: clientX, bottom: clientY, left: clientX, align: 'start' });
  }, []);

  const close = useCallback(() => setAnchor(null), []);

  return { anchor, openBelow, openAtCursor, close };
}