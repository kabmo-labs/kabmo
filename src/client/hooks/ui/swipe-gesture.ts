/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A horizontal finger drag, reported LIVE so a drawer can follow the finger.
 *
 * The main screen is the only place both drawers are closed, so a drag there
 * is unambiguous: moving the content to the RIGHT previews the left drawer
 * (sessions), moving it LEFT previews the right one (panels). The hook does not
 * decide whether the drawer opens — it reports the travel and lets the caller
 * animate, commit or snap back, which is what makes a reverse swipe a cancel.
 *
 * The gesture is armed by a HORIZONTAL move, not by the touch alone: a mostly
 * vertical drag is a scroll and is abandoned before it ever becomes a preview.
 * Three surfaces also keep their own drag:
 *
 * - **A horizontal scroller** — code blocks, screenshot tracks, diff tables —
 *   pans sideways by itself; a drag that starts inside one is theirs.
 * - **A text field** — dragging in an input or textarea moves the caret.
 * - **A second finger** — two fingers are a pinch/zoom, never one drawer.
 *
 * A drag that starts at a screen EDGE is also reported through `onEdge`: on
 * Android that touch is the system's back gesture, and the native shell hands
 * the decision back to the page. The caller can use the report to let a
 * deliberate edge drag win over the system's exit.
 *
 * No `preventDefault`, no `touch-action`: the listeners are passive leaves, so
 * the native scroll, tap and text-selection gestures keep working while the
 * drag is observed.
 */

import { useRef } from 'preact/hooks';

/** Horizontal travel that turns a touch into a drag, in CSS pixels. */
const SWIPE_SLOP_PX = 10;
/** Horizontal travel must beat vertical travel by this factor to start. */
const SWIPE_AXIS_RATIO = 1.5;
/** Width of the screen edge the system back gesture owns, in CSS pixels. */
const EDGE_ZONE_PX = 24;

export type SwipeDirection = 'left' | 'right';

export interface SwipeGestureOptions {
  /** Only the screen that owns the gesture turns it on. */
  enabled: boolean;
  /** The finger committed to a horizontal drag, once per gesture. */
  onStart: (direction: SwipeDirection) => void;
  /** The finger moved: `dx` is the signed travel from the start point. */
  onMove: (dx: number) => void;
  /** The finger lifted after a started drag; `dx` is the final travel. */
  onEnd: (dx: number) => void;
  /** The platform abandoned the drag (a scroll, a second finger, a cancel). */
  onCancel: () => void;
  /** A new accepted touch began; any previous gesture state is abandoned. */
  onBegin?: () => void;
  /** The touch began on the screen edge the system back gesture owns. */
  onEdge?: (edge: SwipeDirection) => void;
}

export interface SwipeGestureHandlers {
  onTouchStart: (event: globalThis.TouchEvent) => void;
  onTouchMove: (event: globalThis.TouchEvent) => void;
  onTouchEnd: (event: globalThis.TouchEvent) => void;
  onTouchCancel: () => void;
}

/** True when the press lands in a field where a horizontal drag moves a caret. */
function startsInTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  const editable = target.getAttribute('contenteditable');
  return editable !== null && editable !== 'false';
}

/** True when the element is a horizontal scroller with overflow to pan. */
function isHorizontalScroller(element: Element): boolean {
  const view = element.ownerDocument?.defaultView;
  const style = view?.getComputedStyle(element);
  if (!style) return false;
  if (style.overflowX !== 'auto' && style.overflowX !== 'scroll') return false;
  return element.scrollWidth > element.clientWidth + 1;
}

/** True when the press lands inside anything that pans sideways by itself. */
function startsInHorizontalScroller(target: EventTarget | null): boolean {
  let element = target instanceof Element ? target : null;
  while (element) {
    if (isHorizontalScroller(element)) return true;
    element = element.parentElement;
  }
  return false;
}

export function useSwipeGesture({
  enabled,
  onStart,
  onMove,
  onEnd,
  onCancel,
  onBegin,
  onEdge,
}: SwipeGestureOptions): SwipeGestureHandlers {
  /** Where this gesture started, or `null` when it was abandoned. */
  const originRef = useRef<{ x: number; y: number } | null>(null);
  /** The direction the drag committed to; `null` until a horizontal move. */
  const directionRef = useRef<SwipeDirection | null>(null);
  // The latest callbacks, so a gesture in flight never calls a handler from the
  // render it started in.
  const optionsRef = useRef({ enabled, onStart, onMove, onEnd, onCancel, onBegin, onEdge });
  optionsRef.current = { enabled, onStart, onMove, onEnd, onCancel, onBegin, onEdge };

  const reset = () => {
    originRef.current = null;
    directionRef.current = null;
  };

  return {
    onTouchStart: (event) => {
      reset();
      if (!optionsRef.current.enabled) return;
      if (event.touches?.length !== 1) return;
      if (startsInTextEntry(event.target) || startsInHorizontalScroller(event.target)) return;
      const touch = event.touches[0];
      originRef.current = { x: touch.clientX, y: touch.clientY };
      optionsRef.current.onBegin?.();

      const width = typeof window === 'undefined' ? 0 : window.innerWidth;
      if (touch.clientX <= EDGE_ZONE_PX) optionsRef.current.onEdge?.('left');
      else if (width > 0 && touch.clientX >= width - EDGE_ZONE_PX) optionsRef.current.onEdge?.('right');
    },
    onTouchMove: (event) => {
      const origin = originRef.current;
      if (!origin) return;
      const touch = event.touches?.[0];
      if (!touch) return;

      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      let direction = directionRef.current;

      if (!direction) {
        // A vertical drag is a scroll: give the gesture up entirely, so a later
        // horizontal drift cannot turn a scroll into a drawer.
        if (Math.abs(dy) >= SWIPE_SLOP_PX && Math.abs(dx) < Math.abs(dy) * SWIPE_AXIS_RATIO) {
          reset();
          return;
        }
        if (Math.abs(dx) < SWIPE_SLOP_PX) return;
        if (Math.abs(dx) < Math.abs(dy) * SWIPE_AXIS_RATIO) return;
        direction = dx > 0 ? 'right' : 'left';
        directionRef.current = direction;
        optionsRef.current.onStart(direction);
      }

      optionsRef.current.onMove(dx);
    },
    onTouchEnd: (event) => {
      const origin = originRef.current;
      const direction = directionRef.current;
      reset();
      if (!origin || !direction) return;
      if (!optionsRef.current.enabled) {
        optionsRef.current.onCancel();
        return;
      }
      if (event.changedTouches?.length !== 1) {
        optionsRef.current.onCancel();
        return;
      }
      optionsRef.current.onEnd(event.changedTouches[0].clientX - origin.x);
    },
    onTouchCancel: () => {
      const started = directionRef.current !== null;
      reset();
      if (started) optionsRef.current.onCancel();
    },
  };
}
