/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The divider between the mounts rail and the working area.
 *
 * A `separator` with a pointer drag, arrow-key adjustment and a double-click
 * reset: the three ways a reader expects to resize a pane, and the only one of
 * them that a mouse-only control would provide is the first.
 */

import type { RailWidthHandle } from './use-rail-width';
import { RAIL_MAX, RAIL_MIN } from './use-rail-width';

export interface RailSplitterProps {
  rail: RailWidthHandle;
}

export function RailSplitter(props: RailSplitterProps) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the mounts rail"
      aria-valuenow={props.rail.width}
      aria-valuemin={RAIL_MIN}
      aria-valuemax={RAIL_MAX}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={(event) => props.rail.startDrag(event)}
      onDblClick={props.rail.reset}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          props.rail.nudge(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          props.rail.nudge(1);
        } else if (event.key === 'Home') {
          event.preventDefault();
          props.rail.set(RAIL_MIN);
        } else if (event.key === 'End') {
          event.preventDefault();
          props.rail.set(RAIL_MAX);
        }
      }}
      class="group relative w-px flex-none cursor-col-resize bg-ink/10 focus-visible:bg-ink/40 focus-visible:outline-none"
    >
      {/* A 1px line is a hard target; this widens the hit area without moving it. */}
      <span class="absolute inset-y-0 -left-1.5 -right-1.5" aria-hidden="true" />
      <span class="absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-ink/40 group-hover:block group-focus-visible:block" aria-hidden="true" />
    </div>
  );
}
