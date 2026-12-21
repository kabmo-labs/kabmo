/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The right column's geometry: which view it draws, how wide it is, and whether
 * it is on screen — plus the rail's hover PREVIEW of another view.
 *
 * Extracted from `WorkspacePanels` for the repository's per-file ceiling, but
 * it earns the boundary: these are one decision (the column's catalog entry,
 * its width, its card, and the refusal that travels back to the navbar), and
 * they were already a single block of arithmetic over measured and stored
 * values. Keeping them here is also what lets the preview resolve through the
 * SAME solver instead of growing a second width path.
 *
 * The preview is deliberately not a second "open": it draws a view at the width
 * that view would take, with no separator and no persisted flag, and it is
 * dropped when the group cannot hold it — a refused preview says nothing.
 */
import { useEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { ResolvedPanel } from '@/client/components/workspace/plugin-panel/catalog';
import { usePanelCatalog } from '@/client/components/workspace/plugin-panel/catalog';
import { usePanelSlotPlugins } from '@/client/components/workspace/plugin-panel/resolve';
import type { ResolvedPluginPanel } from '@/client/components/workspace/plugin-panel/resolve';
import { useAvailableWidth } from '@/client/hooks/workspace/available-width';
import { useSnapResize } from '@/client/hooks/workspace/panel-resize';
import type { RightPanelCard } from '@/client/hooks/workspace/right-panel-card';
import { resolveRightPanelCard, rightPanelChromeWidth } from '@/client/hooks/workspace/right-panel-card';
import { FLOATING_CARD_INSET_PX } from '@/shared/lib/workspace/floating-chrome';
import type { EditorWidthMode, PanelWidths } from '@/shared/lib/workspace/panel-widths';
import type { PanelNavStyle } from '@/shared/lib/workspace/panel-nav';
import { resolveWorkspacePanelWidths } from '@/shared/lib/workspace/workspace-panel-widths';

export interface RightPanelGeometryArgs {
  panelWidths: PanelWidths;
  editorWidthMode: EditorWidthMode;
  showEditor: boolean;
  showRightPanel: boolean;
  showRightSide: boolean;
  chatHidden: boolean;
  /** The stored (or resolved) selection of the right column. */
  activeRightPanel: string;
  rightNav: PanelNavStyle;
  /** The view a rail hover is previewing, or null when none is. */
  preview: string | null;
  /** The refusal that must reach the toggle's owner; see `useRightPanelPresence`. */
  onSuppressed?: ((suppressed: boolean | null) => void) | undefined;
}

export interface RightPanelGeometry {
  /** The measured group, for the resizer's own `onLayoutChanged`. */
  groupRef: RefObject<HTMLDivElement | null>;
  available: number | null;
  /** The area is moving, so a panel follows instantly instead of animating. */
  snapResize: boolean;
  catalog: ResolvedPanel[];
  editorPlugins: ResolvedPluginPanel[];
  activePanel: ResolvedPanel | undefined;
  shownRightPanel: string;
  /** The catalog entry the preview draws, when the pointer names one. */
  previewPanel: ResolvedPanel | undefined;
  /** The preview fits and must be drawn; false collapses it back to the rail. */
  previewShown: boolean;
  editorWidth: number;
  rightWidth: number;
  rightPanelShown: boolean;
  rightPanelMin: number;
  editorMaxSize: number | undefined;
  rightMaxSize: number | undefined;
  handleCount: number;
  rightCard: RightPanelCard;
}

export function useRightPanelGeometry({
  panelWidths,
  editorWidthMode,
  showEditor,
  showRightPanel,
  showRightSide,
  chatHidden,
  activeRightPanel,
  rightNav,
  preview,
  onSuppressed,
}: RightPanelGeometryArgs): RightPanelGeometry {
  // The group's own area: the base every stored fraction is a share of, and the
  // budget the chat floor is subtracted from.
  const groupRef = useRef<HTMLDivElement>(null);
  const available = useAvailableWidth(groupRef);
  // A panel follows the group instantly while the area or the width mode is
  // moving, instead of re-targeting the 200ms transition on every tick.
  const snapResize = useSnapResize(available, chatHidden);

  const catalog = usePanelCatalog();
  // A view moved to the LEFT falls back to the first view this column holds.
  const allPanels = usePanelCatalog('all');
  const movedToLeft = allPanels.some((panel) => panel.id === activeRightPanel && panel.side === 'left');
  const activePanel = catalog.find((panel) => panel.id === activeRightPanel) ?? (movedToLeft ? catalog[0] : undefined);
  const shownRightPanel = activePanel?.id ?? activeRightPanel;
  const previewPanel = preview === null ? undefined : catalog.find((panel) => panel.id === preview);

  // The EDITOR column's plugin slot: a takeover, so this rail is its only switch.
  const editorPlugins = usePanelSlotPlugins();

  // The rail lives INSIDE the right card, so its width is chrome the body does
  // not get. A hidden side has no rail; an edge preview spends the whole width
  // on the view it draws.
  const rightChromeWidth = showRightSide ? rightPanelChromeWidth(rightNav) : 0;

  const {
    editor: editorWidth,
    right: rightWidth,
    rightShown: rightPanelShown,
    previewShown,
    rightSuppressed,
    editorMax: editorMaxSize,
    rightMax: rightMaxSize,
    rightMin: rightPanelMin,
    handleCount,
  } = resolveWorkspacePanelWidths({
    available,
    panelWidths,
    editorWidthMode,
    activeRightPanel: shownRightPanel,
    activePanel,
    previewPanel: previewPanel ?? null,
    showEditor,
    showRightPanel,
    chatHidden,
    rightChromeWidth,
    editorChromeWidth: FLOATING_CARD_INSET_PX,
  });

  const rightCard = resolveRightPanelCard({
    nav: rightNav,
    sideShown: showRightSide,
    suppressed: rightSuppressed,
    shown: rightPanelShown,
    width: rightWidth,
    minWidth: rightPanelMin,
    maxWidth: rightMaxSize,
    previewWidth: previewShown ? rightWidth : null,
  });

  // The refusal travels up to the toggle's owner; `null` before measurement.
  useEffect(() => {
    // `0` is the pre-measurement area as much as `null` is: the observer reports
    // it on the first frame, and the resolver answers "fits" for both.
    onSuppressed?.(available == null || available <= 0 ? null : rightSuppressed);
  }, [available, rightSuppressed, onSuppressed]);

  return {
    groupRef,
    available,
    snapResize,
    catalog,
    editorPlugins,
    activePanel,
    shownRightPanel,
    previewPanel,
    previewShown,
    editorWidth,
    rightWidth,
    rightPanelShown,
    rightPanelMin,
    editorMaxSize,
    rightMaxSize,
    handleCount,
    rightCard,
  };
}
