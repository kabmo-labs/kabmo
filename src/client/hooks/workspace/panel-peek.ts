/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Hover preview for the desktop activity rails.
 *
 * In rail mode a closed column keeps its rail. Hovering one of its marks opens
 * the column's BODY for as long as the pointer stays inside the column's card:
 * the pointer can move into the view and use it, and leaving the card returns
 * the column to its rail. Nothing persisted moves — the stored selection and
 * the stored open flag are the user's, not the pointer's.
 *
 * The two delays are what make a hover affordance behave:
 *
 * - **open** is a hover INTENT, not an enter. The rail is a 44px strip at the
 *   window edge, and every sweep along that edge crosses it; opening on the
 *   first enter made panels flash at the user. Leaving the row cancels the
 *   pending open.
 * - **close** absorbs the jitter of a pointer crossing a card boundary. Since
 *   the rail and the body share one card, moving into the view never leaves it
 *   in the first place; the delay only matters for a wobble out and back.
 */
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { PanelNavSide } from '@/shared/lib/workspace/panel-nav';

/** How long a rail mark must be hovered before its view previews. */
export const PEEK_OPEN_DELAY_MS = 160;

/** How long the pointer may leave the card before a preview closes. */
export const PEEK_CLOSE_DELAY_MS = 120;

/** The view being previewed, and the column it belongs to. */
export interface PanelPeek {
  side: PanelNavSide;
  view: string;
}

export interface PanelPeekHandle {
  peek: PanelPeek | null;
  /** A rail mark was hovered: preview its view once the pointer settles. */
  intent: (side: PanelNavSide, view: string) => void;
  /** The pointer left the mark: drop a pending preview. Never closes one. */
  cancelIntent: () => void;
  /** The pointer is inside the column's card: a pending close is off. */
  hold: () => void;
  /** The pointer left the column's card: close after the grace period. */
  release: (side: PanelNavSide) => void;
  /** Forget the preview outright (the column opened, a drag started, …). */
  clear: () => void;
}

export interface PanelPeekOptions {
  /** Overridable for tests; see `PEEK_OPEN_DELAY_MS`. */
  openDelayMs?: number;
  /** Overridable for tests; see `PEEK_CLOSE_DELAY_MS`. */
  closeDelayMs?: number;
  /**
   * The column is open (or otherwise no longer previewable): a preview must not
   * survive it, or collapsing the column would re-open the preview the pointer
   * left behind.
   */
  dismissed?: boolean;
}

export function usePanelPeek(options: PanelPeekOptions = {}): PanelPeekHandle {
  const { openDelayMs = PEEK_OPEN_DELAY_MS, closeDelayMs = PEEK_CLOSE_DELAY_MS, dismissed = false } = options;
  const [peek, setPeek] = useState<PanelPeek | null>(null);
  // Event handlers run after the render that scheduled them, but reading the
  // state there would close over a stale value; the ref is the truth.
  const peekRef = useRef<PanelPeek | null>(null);
  peekRef.current = peek;
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearOpen = useCallback(() => {
    if (openTimer.current === null) return;
    clearTimeout(openTimer.current);
    openTimer.current = null;
  }, []);

  const clearClose = useCallback(() => {
    if (closeTimer.current === null) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);

  const intent = useCallback(
    (side: PanelNavSide, view: string) => {
      clearClose();
      // Moving along the rail from one mark to the next switches the preview
      // immediately: the pointer is already committed to the rail, and waiting
      // again made the second view feel broken.
      if (peekRef.current !== null) {
        clearOpen();
        setPeek({ side, view });
        return;
      }
      // A move within the same mark restarts nothing: the timer is the intent.
      if (openTimer.current !== null) return;
      openTimer.current = setTimeout(() => {
        openTimer.current = null;
        setPeek({ side, view });
      }, openDelayMs);
    },
    [clearClose, clearOpen, openDelayMs],
  );

  const cancelIntent = useCallback(() => {
    clearOpen();
  }, [clearOpen]);

  const hold = useCallback(() => {
    clearClose();
  }, [clearClose]);

  const release = useCallback(
    (side: PanelNavSide) => {
      clearOpen();
      if (peekRef.current?.side !== side) return;
      clearClose();
      closeTimer.current = setTimeout(() => {
        closeTimer.current = null;
        // A preview opened on the other side during the wait is not ours.
        setPeek((current) => (current?.side === side ? null : current));
      }, closeDelayMs);
    },
    [clearClose, clearOpen, closeDelayMs],
  );

  const clear = useCallback(() => {
    clearOpen();
    clearClose();
    setPeek(null);
  }, [clearClose, clearOpen]);

  useEffect(
    () => () => {
      clearOpen();
      clearClose();
    },
    [clearClose, clearOpen],
  );

  useEffect(() => {
    if (dismissed) clear();
  }, [dismissed, clear]);

  return { peek, intent, cancelIntent, hold, release, clear };
}
