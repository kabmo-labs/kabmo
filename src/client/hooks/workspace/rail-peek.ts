/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rail's hover PREVIEW gate, extracted from `ActivityBar`.
 *
 * The bar decides *whether* a hover may preview; `usePanelPeek` decides *when*
 * the preview opens and closes. This hook owns the one piece of state in
 * between: the row whose click just landed must not preview until the pointer
 * leaves it, or clicking the active mark to collapse the column would be
 * followed by a preview of the column it just closed.
 *
 * It is also the single place the "can hover at all" rules live: a column that
 * is open does not preview, a touch pointer would flash a panel the tap is
 * about to open, and a drag or an open menu owns the pointer.
 */
import { useRef } from 'preact/hooks';

export interface RailPeekArgs {
  /** The surface has a preview at all (`onPeekIntent` was passed). */
  enabled: boolean;
  /** The column is really open — a hover has nothing to reveal. */
  panelOpen: boolean;
  /** A reorder drag is in flight; shifting the row under it would break it. */
  dragging: boolean;
  /** The visibility menu is open above the rail. */
  menuOpen: boolean;
  /** The primary pointer cannot hover (phone, tablet). */
  touch: boolean;
  onPeek: (panel: string) => void;
  /** Drop a preview that has not opened yet. */
  onCancel: () => void;
  /** The mark's own action: open, select or collapse. */
  onClick: (panel: string) => void;
}

export interface RailPeek {
  onRowPointerEnter: (panel: string, pointerType: string) => void;
  onRowPointerLeave: (panel: string) => void;
  onClick: (panel: string) => void;
}

export function useRailPeek({ enabled, panelOpen, dragging, menuOpen, touch, onPeek, onCancel, onClick }: RailPeekArgs): RailPeek {
  const suppressedRow = useRef<string | null>(null);

  return {
    onRowPointerEnter: (panel, pointerType) => {
      if (!enabled || panelOpen) return;
      if (suppressedRow.current === panel) return;
      if (touch || pointerType === 'touch') return;
      if (dragging || menuOpen) return;
      onPeek(panel);
    },
    onRowPointerLeave: (panel) => {
      if (suppressedRow.current === panel) suppressedRow.current = null;
      onCancel();
    },
    onClick: (panel) => {
      // The click owns the outcome; the preview stands down while the pointer
      // rests on this row, so a collapse is not undone by its own hover.
      suppressedRow.current = panel;
      onCancel();
      onClick(panel);
    },
  };
}
