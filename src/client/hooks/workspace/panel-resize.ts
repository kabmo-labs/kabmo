/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The desktop workspace's live-resize rules: when a panel must FOLLOW the
 * group instantly, and which widths a drag commits.
 *
 * Kept beside the width arithmetic because both are consequences of the same
 * fact — the group's area is measured, not known — while the component that
 * uses them owns JSX and nothing else.
 */

import type { RefObject } from 'preact';
import { useRef } from 'preact/hooks';
import type { PanelImperativeHandle } from '@/client/components/layout/desktop-layout/resizer';
import type { EditorWidthMode, PanelWidths } from '@/shared/lib/workspace/panel-widths';

/**
 * Whether the panels should resize WITHOUT their 200ms width animation.
 *
 * Two changes move a panel as a side effect rather than as the point of the
 * click, and both must land in one pass:
 *
 * - the group's area is moving (a sibling column animating, a window resize).
 *   A fixed panel re-targeted its transition on every observer tick, lagged the
 *   container, and the filler handed the difference back afterwards;
 * - compact/full view changed the pair's caps while the editor took the freed
 *   chat width as the filler. A right panel animating toward its new cap made
 *   the editor give those pixels back over the next 200ms.
 *
 * A settled change with the area and the mode unchanged — a view switch, a
 * separator drag's committed width — still animates.
 */
export function useSnapResize(available: number | null, chatHidden: boolean): boolean {
  const lastAvailableRef = useRef<number | null>(available);
  const availableMoving = lastAvailableRef.current !== available;
  lastAvailableRef.current = available;
  const lastChatHiddenRef = useRef(chatHidden);
  const viewModeChanged = lastChatHiddenRef.current !== chatHidden;
  lastChatHiddenRef.current = chatHidden;
  return availableMoving || viewModeChanged;
}

/**
 * Widths of the fixed panels as they are right now, keyed by slot: the editor
 * (source or diff, whichever is showing) and the right panel under the view it
 * currently holds. The chat column is the group's filler, so it has no width
 * of its own to report.
 *
 * Each is stored as a share of the area it was measured in, so the layout
 * follows a window resize instead of holding a pixel value that was only
 * right on the display it was dragged on.
 */
export function readPanelWidths(args: {
  editorPanelRef: RefObject<PanelImperativeHandle | null>;
  rightPanelRef: RefObject<PanelImperativeHandle | null>;
  available: number | null;
  chatHidden: boolean;
  editorWidthMode: EditorWidthMode;
  shownRightPanel: string;
  /**
   * The right panel is OPEN. A rail-only column (closed, but the rail is the way
   * back) is 44px wide and is not a width the user chose; persisting it would
   * reopen the column as a sliver.
   */
  rightPanelOpen?: boolean;
}): PanelWidths {
  const { editorPanelRef, rightPanelRef, available, chatHidden, editorWidthMode, shownRightPanel, rightPanelOpen = true } = args;
  const patch: PanelWidths = {};
  const editor = editorPanelRef.current?.getSize()?.inPixels;
  const right = rightPanelRef.current?.getSize()?.inPixels;
  // With the chat hidden the editor's width is whatever is left over, not a
  // choice — persisting it would overwrite the width the user set for the
  // ordinary layout with the one this mode produced. A drag made here still
  // moves the RIGHT panel, which is the width that was actually chosen.
  if (!chatHidden && editor != null && editor > 0) {
    patch[editorWidthMode] = { px: Math.round(editor), ...(available ? { fraction: editor / available } : {}) };
  }
  if (rightPanelOpen && right != null && right > 0) {
    patch.right = {
      [shownRightPanel]: { px: Math.round(right), ...(available ? { fraction: right / available } : {}) },
    };
  }
  return patch;
}
