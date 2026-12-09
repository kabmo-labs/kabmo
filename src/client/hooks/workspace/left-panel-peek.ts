/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left column's hover preview, rail or edge.
 *
 * A closed column is one of two surfaces: it keeps its 51px rail card, or it
 * collapses to zero. Both feed the same `usePanelPeek` state machine: the rail's
 * marks preview their own view, and the rest of the rail card plus the window
 * edge preview the column's current view (`edge-reveal`). The preview is
 * pointer state only: it never writes the open flag or the selection.
 *
 * A view the dock cannot draw — a stored id whose plugin was removed — is not
 * previewed, and the pending peek is cleared instead of leaving a state nothing
 * renders.
 */
import { useEffect } from 'preact/hooks';
import { EDGE_PEEK_TIMING, useEdgeReveal } from '@/client/hooks/workspace/edge-reveal';
import { RAIL_ONLY_PANEL_WIDTH_PX } from '@/client/hooks/workspace/panel-rail';
import { usePanelPeek, type PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';

export interface LeftPanelPeekArgs {
  open: boolean;
  /** The closed column keeps its rail; the rail card is a wide surface. */
  railMode: boolean;
  /** The view the dock shows, after resolving the stored selection. */
  view: string;
  /** Every id the dock could draw right now. */
  known: ReadonlySet<string>;
}

export interface LeftPanelPeek {
  peek: PanelPeekHandle;
  /** The view the preview draws, or `null` when there is none. */
  preview: string | null;
}

export function useLeftPanelPeek({ open, railMode, view, known }: LeftPanelPeekArgs): LeftPanelPeek {
  // Any closed column can be hovered: the closed rail card (marks and the
  // surface around them) or the window edge when the body — rail or strip —
  // was put away entirely.
  const edge = !open;
  const railSurface = !open && railMode;
  const peek = usePanelPeek({
    dismissed: open,
    ...(edge && !railSurface ? EDGE_PEEK_TIMING : {}),
  });
  useEdgeReveal({
    side: 'left',
    enabled: edge,
    view,
    peek,
    ...(railSurface
      ? {
          widthPx: RAIL_ONLY_PANEL_WIDTH_PX,
          cardSelector: '[data-float-card="left"]',
          ignoreSelector: '[data-panel-row]',
        }
      : {}),
  });

  const previewed = peek.peek?.side === 'left' ? peek.peek.view : null;
  const preview = !open && previewed !== null && known.has(previewed) ? previewed : null;

  const { peek: state, clear } = peek;
  useEffect(() => {
    if (state !== null && !open && preview === null) clear();
  }, [clear, open, preview, state]);

  return { peek, preview };
}
