/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone drawers' finger machinery: the live drag, its settle, and the
 * claim on Android's edge-back gesture.
 *
 * A drawer is a SCREEN here, not a column, so a drag is expressed as the
 * screen's chrome: while the finger is down the screen is an overlay translated
 * by the travel; a release past the commit threshold settles it open, and a
 * release short of it (including a reverse drag) settles it back off screen.
 *
 * Android's system back gesture starts with the same edge touch. The platform
 * takes the gesture and later asks the page (`window.__kabmoBack`) whether it
 * wants it. A drag that actually started keeps a frozen preview and claims that
 * back: the page opens the drawer it had already begun to reveal. If the system
 * cancels the back, no claim arrives and the preview releases itself.
 */

import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { CSSProperties } from 'preact';
import { usePresence } from '@/client/hooks/ui/presence';
import { usePrefersReducedMotion } from '@/client/hooks/ui/media-query';
import { useSwipeGesture, type SwipeGestureHandlers } from '@/client/hooks/ui/swipe-gesture';
import { OVERLAY_EXIT_MS } from '@/shared/lib/ui/motion';
import { registerBackGestureHandler } from '@/client/lib/native/back';

/** Fraction of the screen a drag must cover before the release opens it. */
const SWIPE_COMMIT_PROGRESS = 0.3;
/** How long the release takes to settle open or back off screen. */
const SWIPE_SETTLE_MS = 180;
/**
 * How long a frozen preview waits for the shell's back delegate. The platform
 * cancels the page's touch before it invokes back; this window bridges the two.
 */
const EDGE_BACK_MS = 600;
/** The chrome a drawer wears while it follows the finger or settles. */
const OVERLAY_CLASS = 'absolute inset-0 z-30 w-full pointer-events-none';
const SESSION_OPEN_CLASS = 'flex-1 min-h-0 w-full block';
const SESSION_HIDDEN_CLASS = 'flex-1 min-h-0 w-full hidden';

type DrawerSide = 'left' | 'right';

interface DrawerDrag {
  side: DrawerSide;
  progress: number;
  phase: 'drag' | 'settle';
}

/** How far a drawer sits on screen, 0 (off) to 1 (open). */
function dragProgress(side: DrawerSide, dx: number): number {
  const width = typeof window === 'undefined' ? 0 : window.innerWidth;
  if (!width) return 0;
  const travel = side === 'left' ? dx : -dx;
  return Math.max(0, Math.min(1, travel / width));
}

/** Translate a drawer by its progress; a percentage is independent of width. */
function overlayStyle(progress: number, side: DrawerSide, settling: boolean): CSSProperties {
  const shift = side === 'left' ? progress * 100 - 100 : 100 - progress * 100;
  return {
    transform: `translateX(${shift}%)`,
    transition: settling ? `transform ${SWIPE_SETTLE_MS}ms ease-out` : 'none',
    willChange: 'transform',
  };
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

export interface MobileDrawerSwipeInput {
  /** The main screen owns the swipe (no overlay on top of it). */
  enabled: boolean;
  sessionOpen: boolean;
  rightOpen: boolean;
  openLeft: () => void;
  openRight: () => void;
}

export interface MobileDrawerSwipe {
  /** Touch handlers for the main screen's container. */
  swipeHandlers: SwipeGestureHandlers;
  /** Chrome for the session screen, which stays mounted on purpose. */
  sessionScreen: MobileScreenChrome;
  /** Presence and chrome for the right screen, which mounts on demand. */
  rightScreen: MobileRightScreen;
  /** Claim a system back gesture that began as a drawer drag on the main screen. */
  consumeEdgeBack: () => boolean;
}

export function useMobileDrawerSwipe({
  enabled,
  sessionOpen,
  rightOpen,
  openLeft,
  openRight,
}: MobileDrawerSwipeInput): MobileDrawerSwipe {
  const [drag, setDrag] = useState<DrawerDrag | null>(null);
  /** The system back gesture currently driving a drawer; null between them. */
  const systemRef = useRef<{ side: DrawerSide; progress: number } | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const reducedMotion = usePrefersReducedMotion();
  const settleMs = reducedMotion ? 0 : SWIPE_SETTLE_MS;
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The release decision, read when the settle transition ends. */
  const settleRef = useRef<{ side: DrawerSide; open: boolean } | null>(null);
  /** The in-flight gesture's owner and latest progress, independent of render. */
  const gestureRef = useRef<{ side: DrawerSide; progress: number } | null>(null);
  /**
   * An edge-origin drag the system may turn into a back gesture. Its progress
   * is kept so the drawer can finish opening from where the finger left it.
   */
  const edgeRef = useRef<{ side: DrawerSide; progress: number } | null>(null);
  const edgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleFnRef = useRef<(side: DrawerSide, progress: number) => void>(() => {});

  const finishSettle = useCallback(() => {
    const settled = settleRef.current;
    settleRef.current = null;
    settleTimerRef.current = null;
    if (!settled) return;
    setDrag(null);
    if (!settled.open) return;
    if (settled.side === 'left') openLeft();
    else openRight();
  }, [openLeft, openRight]);

  useEffect(
    () => () => {
      clearTimeout(settleTimerRef.current ?? undefined);
      clearTimeout(edgeTimerRef.current ?? undefined);
    },
    [],
  );

  const settle = (side: DrawerSide, progress: number) => {
    const open = progress >= SWIPE_COMMIT_PROGRESS;
    if (settleTimerRef.current !== null) clearTimeout(settleTimerRef.current);
    if (settleMs === 0) {
      setDrag(null);
      if (open && side === 'left') openLeft();
      else if (open) openRight();
      return;
    }
    settleRef.current = { side, open };
    setDrag({ side, progress: open ? 1 : 0, phase: 'settle' });
    settleTimerRef.current = setTimeout(finishSettle, settleMs);
  };
  settleFnRef.current = settle;

  // Android 14's predictive-back stream, forwarded by the shell. The system
  // owns the touch, so the local gesture stands down and this becomes the drag:
  // start pins the edge's drawer, progress moves it, and commit is the release.
  useEffect(
    () =>
      registerBackGestureHandler((event) => {
        if (event.phase === 'start') {
          if (!enabledRef.current || event.edge === 'none') return false;
          // The system owns the touch now; drop the local gesture and its claim.
          gestureRef.current = null;
          edgeRef.current = null;
          clearTimeout(edgeTimerRef.current ?? undefined);
          edgeTimerRef.current = null;
          if (settleTimerRef.current !== null) {
            clearTimeout(settleTimerRef.current);
            settleTimerRef.current = null;
            settleRef.current = null;
          }
          const side: DrawerSide = event.edge === 'left' ? 'left' : 'right';
          const progress = Math.max(0, Math.min(1, event.progress));
          systemRef.current = { side, progress };
          setDrag({ side, progress, phase: 'drag' });
          return false;
        }

        const system = systemRef.current;
        if (!system) return false;
        if (event.phase === 'progress') {
          system.progress = Math.max(0, Math.min(1, event.progress));
          setDrag((current) => {
            if (!current || current.phase !== 'drag' || current.side !== system.side) return current;
            if (current.progress === system.progress) return current;
            return { ...current, progress: system.progress };
          });
          return false;
        }

        systemRef.current = null;
        if (event.phase === 'cancel' || !enabledRef.current) {
          settleFnRef.current(system.side, 0);
          return false;
        }
        settleFnRef.current(system.side, 1);
        return true;
      }),
    [],
  );

  const swipeHandlers = useSwipeGesture({
    enabled,
    onBegin: () => {
      if (systemRef.current) return;
      // A new touch abandons a frozen preview; an animating settle keeps going.
      clearTimeout(edgeTimerRef.current ?? undefined);
      edgeTimerRef.current = null;
      edgeRef.current = null;
      setDrag((current) => (current?.phase === 'drag' ? null : current));
    },
    onEdge: (edge) => {
      if (systemRef.current) return;
      // Only a drag that actually starts claims the system gesture; this is a
      // candidate until `onStart` confirms the direction.
      edgeRef.current = { side: edge === 'left' ? 'left' : 'right', progress: 0 };
    },
    onStart: (direction) => {
      if (systemRef.current) return;
      // A new drag supersedes a settle that is still animating.
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
        settleRef.current = null;
      }
      const side: DrawerSide = direction === 'right' ? 'left' : 'right';
      // A touch that began at an edge only claims the BACK direction: left
      // edge with a rightward drag opens the left drawer, and vice versa.
      if (edgeRef.current && edgeRef.current.side !== side) edgeRef.current = null;
      clearTimeout(edgeTimerRef.current ?? undefined);
      edgeTimerRef.current = null;
      gestureRef.current = { side, progress: 0 };
      setDrag({ side, progress: 0, phase: 'drag' });
    },
    onMove: (dx) => {
      if (systemRef.current) return;
      const gesture = gestureRef.current;
      if (!gesture) return;
      gesture.progress = dragProgress(gesture.side, dx);
      if (edgeRef.current && edgeRef.current.side === gesture.side) {
        edgeRef.current.progress = gesture.progress;
      }
      setDrag((current) => {
        if (!current || current.phase !== 'drag') return current;
        if (current.progress === gesture.progress) return current;
        return { ...current, progress: gesture.progress };
      });
    },
    onEnd: (dx) => {
      if (systemRef.current) return;
      const gesture = gestureRef.current;
      gestureRef.current = null;
      edgeRef.current = null;
      clearTimeout(edgeTimerRef.current ?? undefined);
      edgeTimerRef.current = null;
      if (!gesture) return;
      settle(gesture.side, dragProgress(gesture.side, dx));
    },
    onCancel: () => {
      if (systemRef.current) return;
      gestureRef.current = null;
      const claim = edgeRef.current;
      if (!claim || claim.progress <= 0) {
        edgeRef.current = null;
        setDrag(null);
        return;
      }
      // The system took the touch. Keep the drawer where the finger left it:
      // the shell's back delegate either commits it or this timer releases it.
      clearTimeout(edgeTimerRef.current ?? undefined);
      edgeTimerRef.current = setTimeout(() => {
        edgeTimerRef.current = null;
        edgeRef.current = null;
        setDrag(null);
      }, EDGE_BACK_MS);
    },
  });

  /**
   * The shell's `window.__kabmoBack` asks here before it walks history or
   * exits. On the main screen an edge drag that the system cancelled becomes a
   * drawer open instead, so the page wins the gesture it had already started.
   */
  const consumeEdgeBack = useCallback(() => {
    const claim = edgeRef.current;
    if (!claim || claim.progress <= 0) return false;
    edgeRef.current = null;
    clearTimeout(edgeTimerRef.current ?? undefined);
    edgeTimerRef.current = null;
    settleFnRef.current(claim.side, 1);
    return true;
  }, []);

  // The right screen exists only while it is open or a drag is previewing it;
  // `usePresence` keeps its node alive for the exit after a cancelled drag.
  const rightActive = rightOpen || drag?.side === 'right';
  const rightPresence = usePresence(rightActive, OVERLAY_EXIT_MS);

  const sessionScreen: MobileScreenChrome = sessionOpen
    ? { className: SESSION_OPEN_CLASS }
    : drag?.side === 'left'
      ? { className: OVERLAY_CLASS, style: overlayStyle(drag.progress, 'left', drag.phase === 'settle') }
      : { className: SESSION_HIDDEN_CLASS };

  let rightScreen: MobileRightScreen;
  if (rightOpen) {
    rightScreen = {
      mounted: rightPresence.mounted,
      leaving: rightPresence.leaving,
      className: `flex-1 min-h-0 w-full ${rightPresence.leaving ? 'presence-leaving pointer-events-none' : 'presence-fade'}`,
    };
  } else if (rightPresence.mounted) {
    // Preview or exit: the screen rides its own translate. A cancelled drag
    // leaves it already off screen, so the exit has nothing left to animate
    // horizontally and only the presence fade runs.
    rightScreen = {
      mounted: true,
      leaving: rightPresence.leaving,
      className: OVERLAY_CLASS,
      style: overlayStyle(drag?.side === 'right' ? drag.progress : 0, 'right', drag?.phase === 'settle'),
    };
  } else {
    rightScreen = { mounted: false, leaving: false, className: SESSION_HIDDEN_CLASS };
  }

  return { swipeHandlers, sessionScreen, rightScreen, consumeEdgeBack };
}
