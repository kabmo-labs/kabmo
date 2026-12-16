/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone drawers' pure model: drag geometry, which gesture belongs to which
 * drawer, and the chrome a screen wears for one render.
 *
 * Opening and closing are the same drag seen from opposite directions. On the
 * main screen a rightward drag opens the left drawer and a leftward drag opens
 * the right one. While a drawer is open, the reverse drag closes THAT drawer:
 * leftward for the left drawer, rightward for the right drawer. The other
 * direction is ignored, so a drawer cannot open its twin through itself.
 */

import type { CSSProperties } from 'preact';
import type { SwipeDirection, SwipeGestureHandlers } from '@/client/hooks/ui/swipe-gesture';

/** Fraction of the screen a drag must cover to stay/commit in the target state. */
export const SWIPE_COMMIT_PROGRESS = 0.3;
/** How long the release takes to settle open or back off screen. */
export const SWIPE_SETTLE_MS = 180;
/**
 * How long a frozen preview waits for the shell's back delegate. The platform
 * cancels the page's touch before it invokes back; this window bridges the two.
 */
export const EDGE_BACK_MS = 600;

/** The chrome a drawer wears while it follows the finger or settles. */
export const OVERLAY_CLASS = 'absolute inset-0 z-30 w-full pointer-events-none';
const SESSION_OPEN_CLASS = 'flex-1 min-h-0 w-full block';
const SESSION_HIDDEN_CLASS = 'flex-1 min-h-0 w-full hidden';
const SCREEN_DRAG_CLASS = 'flex-1 min-h-0 w-full block pointer-events-none';

export type DrawerSide = 'left' | 'right';
/** A drag either opens the drawer it started on the main screen or closes an open one. */
export type DrawerMode = 'open' | 'close';

export interface DrawerDrag {
  side: DrawerSide;
  mode: DrawerMode;
  progress: number;
  phase: 'drag' | 'settle';
}

/** The in-flight gesture's owner and latest progress, independent of render. */
export interface DrawerGesture {
  side: DrawerSide;
  mode: DrawerMode;
  progress: number;
}

/** The drag state a touch or system gesture resolves to before any movement. */
export interface DrawerStart {
  side: DrawerSide;
  mode: DrawerMode;
}

/**
 * How far a drawer sits on screen, 0 (off) to 1 (open).
 *
 * `dx` is the finger's signed travel. Opening moves the drawer in from its
 * edge; closing drags it back out, so the same travel lowers progress.
 */
export function dragProgress(side: DrawerSide, dx: number, mode: DrawerMode): number {
  const width = typeof window === 'undefined' ? 0 : window.innerWidth;
  if (!width) return mode === 'close' ? 1 : 0;
  // Opening travels IN from the edge (left drawer: rightward); closing travels
  // OUT toward it (left drawer: leftward). The same dx means opposite things.
  const travel = mode === 'close'
    ? (side === 'left' ? -dx : dx)
    : (side === 'left' ? dx : -dx);
  const progress = mode === 'close' ? 1 - travel / width : travel / width;
  return Math.max(0, Math.min(1, progress));
}

/** Translate a drawer by its progress; a percentage is independent of width. */
export function overlayStyle(progress: number, side: DrawerSide, settling: boolean): CSSProperties {
  const shift = side === 'left' ? progress * 100 - 100 : 100 - progress * 100;
  return {
    transform: `translateX(${shift}%)`,
    transition: settling ? `transform ${SWIPE_SETTLE_MS}ms ease-out` : 'none',
    willChange: 'transform',
  };
}

/** Which drawer a touch's horizontal direction drives from the current screen. */
export function gestureStart(
  direction: SwipeDirection,
  sessionOpen: boolean,
  rightOpen: boolean,
): DrawerStart | null {
  if (sessionOpen) return direction === 'left' ? { side: 'left', mode: 'close' } : null;
  if (rightOpen) return direction === 'right' ? { side: 'right', mode: 'close' } : null;
  return direction === 'right'
    ? { side: 'left', mode: 'open' }
    : { side: 'right', mode: 'open' };
}

/** Which drawer a system back gesture drives; an open drawer always closes. */
export function systemGestureStart(
  edge: SwipeDirection,
  sessionOpen: boolean,
  rightOpen: boolean,
): DrawerStart {
  if (sessionOpen) return { side: 'left', mode: 'close' };
  if (rightOpen) return { side: 'right', mode: 'close' };
  return edge === 'left' ? { side: 'left', mode: 'open' } : { side: 'right', mode: 'open' };
}

/**
 * Map Android's back-gesture progress onto drawer progress. An opening drawer
 * enters as the system gesture advances; a closing drawer leaves as it does.
 */
export function backProgress(mode: DrawerMode, progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  return mode === 'close' ? 1 - clamped : clamped;
}

/** The chrome a screen wears for one render. */
export interface MobileScreenChrome {
  className: string;
  style?: CSSProperties;
}

export interface MobileRightScreen extends MobileScreenChrome {
  /** The caller renders the right screen only while this is true. */
  mounted: boolean;
  /** The screen is running its exit and should stay non-interactive. */
  leaving: boolean;
}

export interface DrawerPresence {
  mounted: boolean;
  leaving: boolean;
}

export interface MobileDrawerSwipeInput {
  /** The current screen allows a drawer drag (no full-screen surface above it). */
  enabled: boolean;
  sessionOpen: boolean;
  rightOpen: boolean;
  openLeft: () => void;
  openRight: () => void;
  closeDrawer: () => void;
}

export interface MobileDrawerSwipe {
  /** Touch handlers for every screen that can drive a drawer. */
  swipeHandlers: SwipeGestureHandlers;
  /** Chrome for the session screen, which stays mounted on purpose. */
  sessionScreen: MobileScreenChrome;
  /** Presence and chrome for the right screen, which mounts on demand. */
  rightScreen: MobileRightScreen;
  /** Claim a system back gesture that began as a drawer drag on the main screen. */
  consumeEdgeBack: () => boolean;
}

/** The two drawers' chrome, for an open drawer, a finger drag, or their exit. */
export function drawerChrome(
  sessionOpen: boolean,
  rightOpen: boolean,
  drag: DrawerDrag | null,
  rightPresence: DrawerPresence,
): { sessionScreen: MobileScreenChrome; rightScreen: MobileRightScreen } {
  const leftDrag = drag?.side === 'left' ? drag : null;
  const rightDrag = drag?.side === 'right' ? drag : null;

  let sessionScreen: MobileScreenChrome;
  if (sessionOpen) {
    sessionScreen = leftDrag
      ? { className: SCREEN_DRAG_CLASS, style: overlayStyle(leftDrag.progress, 'left', leftDrag.phase === 'settle') }
      : { className: SESSION_OPEN_CLASS };
  } else if (leftDrag) {
    sessionScreen = { className: OVERLAY_CLASS, style: overlayStyle(leftDrag.progress, 'left', leftDrag.phase === 'settle') };
  } else {
    sessionScreen = { className: SESSION_HIDDEN_CLASS };
  }

  let rightScreen: MobileRightScreen;
  if (rightOpen) {
    rightScreen = rightDrag
      ? {
          mounted: rightPresence.mounted,
          leaving: rightPresence.leaving,
          className: SCREEN_DRAG_CLASS,
          style: overlayStyle(rightDrag.progress, 'right', rightDrag.phase === 'settle'),
        }
      : {
          mounted: rightPresence.mounted,
          leaving: rightPresence.leaving,
          className: `flex-1 min-h-0 w-full ${rightPresence.leaving ? 'presence-leaving pointer-events-none' : 'presence-fade'}`,
        };
  } else if (rightPresence.mounted) {
    // Preview or exit: the screen rides its own translate. A cancelled drag
    // leaves it already off screen, so the exit has only the presence fade.
    rightScreen = {
      mounted: true,
      leaving: rightPresence.leaving,
      className: OVERLAY_CLASS,
      style: overlayStyle(rightDrag ? rightDrag.progress : 0, 'right', rightDrag?.phase === 'settle'),
    };
  } else {
    rightScreen = { mounted: false, leaving: false, className: SESSION_HIDDEN_CLASS };
  }

  return { sessionScreen, rightScreen };
}
