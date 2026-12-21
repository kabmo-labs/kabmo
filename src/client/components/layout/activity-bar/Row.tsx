/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One row of an activity bar: the mark, its drag and drop, and the edge that
 * ties it to the row above.
 *
 * Extracted from `ActivityBar` for the repository's per-file ceiling, and it
 * keeps one fact in one place: the rail's edge and its active BRACKET are drawn
 * inside the row, so the caps line up with the panel header beside them. The
 * bar above passes only state and gestures; the row owns no catalog knowledge.
 *
 * The pointer handlers are the hover PREVIEW's trigger. The bar decides whether
 * a preview may start (the column is closed, no drag, no menu, a fine pointer);
 * the row only reports what the pointer did.
 */

import type { TargetedDragEvent, TargetedPointerEvent } from 'preact';
import type { PanelCatalogSide, ResolvedPanel } from '@/client/components/workspace/plugin-panel/catalog';
import { PanelButton } from '@/client/components/layout/PanelButton';

export interface RailRowProps {
  panel: ResolvedPanel;
  side: PanelCatalogSide;
  /** A grouping hairline is drawn above this row. */
  dividerBefore: boolean;
  /** The row is not the first, so its active bracket draws a top cap. */
  hasTopCap: boolean;
  isActive: boolean;
  draggable: boolean;
  isDragging: boolean;
  showGitDot: boolean;
  onClick: () => void;
  onDragStart: (event: TargetedDragEvent<HTMLElement>) => void;
  onDragOver: (event: TargetedDragEvent<HTMLElement>) => void;
  onDrop: (event: TargetedDragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onPointerEnter: (event: TargetedPointerEvent<HTMLElement>) => void;
  /** Leaving the MARK only drops a pending preview; the card owns closing. */
  onPointerLeave: () => void;
}

export function RailRow({
  panel,
  side,
  dividerBefore,
  hasTopCap,
  isActive,
  draggable,
  isDragging,
  showGitDot,
  onClick,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onPointerEnter,
  onPointerLeave,
}: RailRowProps) {
  return (
    <div
      data-panel-row={panel.id}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      // The rail's edge is drawn INSIDE each row: a border on the nav is one
      // line the active row cannot open, and a wrapper border shifts the caps
      // in by its own 1px. An absolute hairline at the row's edge spans the
      // row's full height (button + the 4px gap `pb-1` owns) and lines up
      // exactly with the caps below.
      className={`relative w-full pb-1 ${isActive ? 'glass-chrome bg-paper' : ''}`}
    >
      {dividerBefore ? <div className="w-6 mx-auto border-t border-ink/10 my-1" /> : null}
      {/* The active row is a BRACKET: no vertical hairline, caps top and bottom.
          The neighbours' segments end on those caps, so the rail opens into the
          view it names.
          - TOP cap omitted on the first row: no line above the dock.
          - BOTTOM cap is NOT tied to the last row: the rail's empty tail
            (`flex-1` + padding) continues below it, so the last mark is not on
            the dock's floor.
          - TOP cap is offset -1px so it lands ON the row boundary, the same
            pixel as the `PanelHeader`'s `border-b` beside it; `top-0` read as a
            kink across the seam. Inline because `-top-px` is not in this
            stylesheet's utility set. */}
      {isActive ? (
        <>
          {hasTopCap ? (
            <span
              aria-hidden="true"
              data-panel-rail-cap="top"
              style={{ top: '-1px' }}
              className="pointer-events-none absolute inset-x-0 h-px bg-ink/10"
            />
          ) : null}
          <span
            aria-hidden="true"
            data-panel-rail-cap="bottom"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-ink/10"
          />
        </>
      ) : (
        <span
          aria-hidden="true"
          data-panel-rail-edge=""
          className={`pointer-events-none absolute inset-y-0 w-px bg-ink/10 ${
            side === 'left' ? 'right-0' : 'left-0'
          }`}
        />
      )}
      <PanelButton
        panel={panel}
        draggable={draggable}
        isActive={isActive}
        isDragging={isDragging}
        onClick={onClick}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onDragEnd={onDragEnd}
        showGitDot={showGitDot}
      />
    </div>
  );
}
