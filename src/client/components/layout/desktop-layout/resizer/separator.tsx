/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The drag handle between two panels. Dragging transfers pixels from the
 * previous sibling panel to the next sibling panel, clamped by both sides,
 * and commits one `onLayoutChanged(_, { isUserInteraction: true })` per drag.
 *
 * While a drag is active, a fixed overlay blocks pointer capture — most
 * importantly the browser panel's iframe, which would otherwise swallow
 * pointermove events mid-drag.
 *
 * Split out of `index.tsx` for the per-file ceiling; the `Group` context is the
 * same one the panels register in, so the handle resolves its neighbours
 * exactly as before.
 */

import { useCallback, useContext, useRef } from 'preact/compat';
import type { ComponentChildren, RefObject } from 'preact';
import type { CSSProperties } from 'preact';
import { GroupContext } from '@/client/components/layout/desktop-layout/resizer';
import { useSeparatorDrag } from '@/client/components/layout/desktop-layout/resizer/separator-drag';

export function Separator(props: {
  className?: string;
  style?: CSSProperties;
  children?: ComponentChildren;
  /** The host element, for a caller that needs to observe it (hover, measurement). */
  hostRef?: RefObject<HTMLDivElement | null>;
}) {
  const { className, style, children, hostRef: externalHostRef } = props;
  const group = useContext(GroupContext);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const setHost = useCallback(
    (node: HTMLDivElement | null) => {
      hostRef.current = node;
      if (externalHostRef) externalHostRef.current = node;
    },
    [externalHostRef],
  );

  if (!group) {
    throw new Error('<Separator> must be rendered inside a <Group>');
  }
  const { orientation, panels, onLayoutChanged } = group;
  const { dragging, guidePx, onPointerDown } = useSeparatorDrag(hostRef, orientation, panels, onLayoutChanged);

  return (
    <div
      ref={setHost}
      data-separator=""
      role="separator"
      aria-orientation={orientation === 'horizontal' ? 'vertical' : 'horizontal'}
      className={className}
      style={style}
      onPointerDown={onPointerDown}
      onDragStart={(e: DragEvent) => e.preventDefault()}
    >
      {children}
      {dragging && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            cursor: orientation === 'horizontal' ? 'col-resize' : 'row-resize',
          } as CSSProperties}
        />
      )}
      {guidePx !== null && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            ...(orientation === 'horizontal'
              ? { left: `${guidePx}px`, top: 0, bottom: 0, width: '1px' }
              : { top: `${guidePx}px`, left: 0, right: 0, height: '1px' }),
            zIndex: 9998,
            pointerEvents: 'none',
            background: 'var(--theme-ink)',
            opacity: 0.35,
          } as CSSProperties}
        />
      )}
    </div>
  );
}
