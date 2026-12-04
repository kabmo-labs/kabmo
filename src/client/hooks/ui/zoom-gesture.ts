/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The pointer half of a zoom surface: one contact pans, two contacts pinch.
 *
 * Both full-size viewers bind this and then answer it with their own state
 * shape — the editor stage keeps `{scale,x,y}`, the full-screen shell anchors
 * its `zoomTo` — but the gesture itself (which contact is captured, when a
 * drag must yield to a pinch, and how a lifted finger hands panning back)
 * is one contract. Two copies is how a pinch leaves the other viewer frozen.
 */

import { useCallback, useRef, useState } from 'preact/hooks';
import type { TargetedPointerEvent } from 'preact';
import { PinchTracker } from '@/client/lib/ui/pinch';
import type { PinchFrame } from '@/client/lib/ui/pinch';

interface Drag {
  pointerId: number;
  x: number;
  y: number;
}

export interface ZoomGestureOptions {
  /** Pan by a pointer delta, in client px. */
  onPan: (dx: number, dy: number) => void;
  /** Scale and pan by a pinch frame. */
  onPinch: (frame: PinchFrame) => void;
  /** Whether a new drag may start; the editor waits for a measurement. */
  canDrag?: boolean;
  /** A contact landed and the reader is now driving the view. */
  onStart?: () => void;
}

export function useZoomGesture({ onPan, onPinch, canDrag = true, onStart }: ZoomGestureOptions) {
  const dragRef = useRef<Drag | null>(null);
  const pinchRef = useRef<PinchTracker | null>(null);
  const pinch = (pinchRef.current ??= new PinchTracker());
  const [dragging, setDragging] = useState(false);

  const onPointerDown = useCallback(
    (event: TargetedPointerEvent<HTMLElement>) => {
      if (event.button !== 0 || !canDrag) return;
      onStart?.();
      // A mouse has one contact; only touch and pen can form a pinch.
      if (event.pointerType !== 'mouse') pinch.begin(event.pointerId, event.clientX, event.clientY);
      event.currentTarget.setPointerCapture(event.pointerId);
      if (pinch.pinching) {
        dragRef.current = null;
        setDragging(false);
        return;
      }
      dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      setDragging(true);
    },
    [canDrag, onStart, pinch],
  );

  const onPointerMove = useCallback(
    (event: TargetedPointerEvent<HTMLElement>) => {
      const frame = pinch.move(event.pointerId, event.clientX, event.clientY);
      if (frame) {
        onPinch(frame);
        return;
      }
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      onPan(dx, dy);
    },
    [pinch, onPinch, onPan],
  );

  const onPointerUp = useCallback(
    (event: TargetedPointerEvent<HTMLElement>) => {
      const remaining = pinch.end(event.pointerId);
      if (dragRef.current?.pointerId === event.pointerId) {
        dragRef.current = null;
        setDragging(false);
      }
      // Lifting one finger out of a pinch hands panning to the other one,
      // instead of freezing the picture until a new press.
      if (remaining && !dragRef.current) {
        dragRef.current = { pointerId: remaining.id, x: remaining.x, y: remaining.y };
        setDragging(true);
      }
    },
    [pinch],
  );

  return {
    dragging,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
  };
}
