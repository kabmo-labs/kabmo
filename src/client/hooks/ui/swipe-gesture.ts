/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A horizontal finger swipe, for the phone layout's two drawers.
 *
 * The main screen is the only place both drawers are closed, so a swipe there
 * is unambiguous: dragging the content to the RIGHT reveals the left drawer
 * (sessions), dragging it to the LEFT reveals the right one (panels). The hook
 * returns touch handlers to spread onto that screen's container, which keeps
 * the gesture scoped to the surface that owns it — a swipe inside an editor or
 * a dialog is not a drawer request.
 *
 * Three rules keep the gesture from stealing scrolls and selection:
 *
 * - **Vertical movement wins.** A flick that is mostly vertical is a scroll,
 *   so a horizontal drag must clear the axis ratio as well as the distance.
 * - **A horizontal scroller owns its own drag.** Code blocks, screenshot tracks
 *   and diff tables pan sideways; a swipe that starts inside one is theirs.
 * - **A text field owns its own drag.** Dragging in an input moves the caret.
 *
 * No `preventDefault`, no `touch-action`: the listeners are passive leaves, so
 * the native scroll, tap and text-selection gestures keep working while the
 * swipe is observed.
 */

import { useRef } from 'preact/hooks';

/** Distance a finger must travel horizontally to count, in CSS pixels. */
const SWIPE_MIN_PX = 56;
/** A drag slower than this is a deliberate pan or a selection, not a flick. */
const SWIPE_MAX_MS = 700;
/** Horizontal travel must beat vertical travel by this factor. */
const SWIPE_AXIS_RATIO = 1.5;

export interface SwipeGestureOptions {
  /** Only the screen that owns the gesture turns it on. */
  enabled: boolean;
  /** The finger moved LEFT: the right drawer's gesture. */
  onSwipeLeft: () => void;
  /** The finger moved RIGHT: the left drawer's gesture. */
  onSwipeRight: () => void;
}

export interface SwipeGestureHandlers {
  onTouchStart: (event: globalThis.TouchEvent) => void;
  onTouchEnd: (event: globalThis.TouchEvent) => void;
  onTouchCancel: () => void;
}

interface SwipeOrigin {
  x: number;
  y: number;
  at: number;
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
  onSwipeLeft,
  onSwipeRight,
}: SwipeGestureOptions): SwipeGestureHandlers {
  const originRef = useRef<SwipeOrigin | null>(null);
  // The latest callbacks, so a re-render never leaves a gesture reading a
  // handler from the render it started in.
  const optionsRef = useRef({ enabled, onSwipeLeft, onSwipeRight });
  optionsRef.current = { enabled, onSwipeLeft, onSwipeRight };

  const cancel = () => {
    originRef.current = null;
  };

  return {
    onTouchStart: (event) => {
      cancel();
      if (!optionsRef.current.enabled) return;
      if (event.touches?.length !== 1) return;
      if (startsInTextEntry(event.target) || startsInHorizontalScroller(event.target)) return;
      const touch = event.touches[0];
      originRef.current = { x: touch.clientX, y: touch.clientY, at: Date.now() };
    },
    onTouchEnd: (event) => {
      const origin = originRef.current;
      cancel();
      if (!origin) return;
      if (!optionsRef.current.enabled) return;
      if (event.changedTouches?.length !== 1) return;

      const touch = event.changedTouches[0];
      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      if (Date.now() - origin.at > SWIPE_MAX_MS) return;
      if (Math.abs(dx) < SWIPE_MIN_PX) return;
      if (Math.abs(dx) < Math.abs(dy) * SWIPE_AXIS_RATIO) return;

      if (dx > 0) optionsRef.current.onSwipeRight();
      else optionsRef.current.onSwipeLeft();
    },
    onTouchCancel: cancel,
  };
}
