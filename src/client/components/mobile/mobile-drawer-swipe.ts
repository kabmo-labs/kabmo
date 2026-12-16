/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone drawers' finger machinery: the live drag, its settle, and the
 * claim on Android's edge-back gesture.
 *
 * A drawer is a SCREEN here, not a column, so a drag is expressed as the
 * screen's chrome: while the finger is down the screen is translated by the
 * travel; a release past the commit threshold settles it into the target state
 * (open when dragging from the main screen, closed when dragging an open
 * drawer back), and a reverse drag settles it back. The pure geometry, start
 * mapping and chrome live in `mobile-drawer-swipe-model`.
 *
 * Android's system back gesture starts with the same edge touch. The platform
 * takes the gesture and later asks the page (`window.__kabmoBack`) whether it
 * wants it. A drag that actually started keeps a frozen preview and claims that
 * back: the page opens the drawer it had already begun to reveal. If the system
 * cancels the back, no claim arrives and the preview releases itself.
 */

import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { usePresence } from '@/client/hooks/ui/presence';
import { usePrefersReducedMotion } from '@/client/hooks/ui/media-query';
import { useSwipeGesture } from '@/client/hooks/ui/swipe-gesture';
import { OVERLAY_EXIT_MS } from '@/shared/lib/ui/motion';
import { registerBackGestureHandler } from '@/client/lib/native/back';
import {
  backProgress,
  drawerChrome,
  dragProgress,
  EDGE_BACK_MS,
  gestureStart,
  SWIPE_COMMIT_PROGRESS,
  SWIPE_SETTLE_MS,
  systemGestureStart,
  type DrawerDrag,
  type DrawerGesture,
  type DrawerMode,
  type DrawerSide,
  type MobileDrawerSwipe,
  type MobileDrawerSwipeInput,
} from '@/client/components/mobile/mobile-drawer-swipe-model';

export function useMobileDrawerSwipe({
  enabled,
  sessionOpen,
  rightOpen,
  openLeft,
  openRight,
  closeDrawer,
}: MobileDrawerSwipeInput): MobileDrawerSwipe {
  const [drag, setDrag] = useState<DrawerDrag | null>(null);
  /** The system back gesture currently driving a drawer; null between them. */
  const systemRef = useRef<DrawerGesture | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const sessionOpenRef = useRef(sessionOpen);
  sessionOpenRef.current = sessionOpen;
  const rightOpenRef = useRef(rightOpen);
  rightOpenRef.current = rightOpen;

  const reducedMotion = usePrefersReducedMotion();
  const settleMs = reducedMotion ? 0 : SWIPE_SETTLE_MS;
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The release decision, read when the settle transition ends. */
  const settleRef = useRef<{ side: DrawerSide; open: boolean; mode: DrawerMode } | null>(null);
  /** The in-flight touch gesture, independent of render. */
  const gestureRef = useRef<DrawerGesture | null>(null);
  /**
   * An edge-origin drag the system may turn into a back gesture. Its progress
   * is kept so the drawer can finish opening from where the finger left it.
   */
  const edgeRef = useRef<{ side: DrawerSide; progress: number } | null>(null);
  const edgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleFnRef = useRef<(side: DrawerSide, progress: number, mode: DrawerMode) => void>(() => {});

  const finishSettle = useCallback(() => {
    const settled = settleRef.current;
    settleRef.current = null;
    settleTimerRef.current = null;
    if (!settled) return;
    setDrag(null);
    if (settled.mode === 'close') {
      if (!settled.open) closeDrawer();
      return;
    }
    if (!settled.open) return;
    if (settled.side === 'left') openLeft();
    else openRight();
  }, [closeDrawer, openLeft, openRight]);

  useEffect(
    () => () => {
      clearTimeout(settleTimerRef.current ?? undefined);
      clearTimeout(edgeTimerRef.current ?? undefined);
    },
    [],
  );

  /**
   * Settle a drag from `progress`. `open` is the threshold hit: an opening drag
   * opens when it is, and a closing drag closes when it is NOT.
   */
  const settle = (side: DrawerSide, progress: number, mode: DrawerMode) => {
    const open = progress >= SWIPE_COMMIT_PROGRESS;
    if (settleTimerRef.current !== null) clearTimeout(settleTimerRef.current);
    if (settleMs === 0) {
      setDrag(null);
      if (mode === 'close') {
        if (!open) closeDrawer();
        return;
      }
      if (!open) return;
      if (side === 'left') openLeft();
      else openRight();
      return;
    }
    settleRef.current = { side, open, mode };
    setDrag({ side, progress: open ? 1 : 0, phase: 'settle', mode });
    settleTimerRef.current = setTimeout(finishSettle, settleMs);
  };
  settleFnRef.current = settle;

  // Android 14's predictive-back stream, forwarded by the shell. The system
  // owns the touch, so the local gesture stands down and this becomes the drag:
  // start pins the drawer, progress moves it, and commit is the release.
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
          const start = systemGestureStart(event.edge, sessionOpenRef.current, rightOpenRef.current);
          const progress = backProgress(start.mode, event.progress);
          systemRef.current = { ...start, progress };
          setDrag({ ...start, progress, phase: 'drag' });
          return false;
        }

        const system = systemRef.current;
        if (!system) return false;
        if (event.phase === 'progress') {
          system.progress = backProgress(system.mode, event.progress);
          setDrag((current) => {
            if (!current || current.phase !== 'drag') return current;
            if (current.side !== system.side || current.mode !== system.mode) return current;
            if (current.progress === system.progress) return current;
            return { ...current, progress: system.progress };
          });
          return false;
        }

        systemRef.current = null;
        if (event.phase === 'cancel' || !enabledRef.current) {
          settleFnRef.current(system.side, system.mode === 'close' ? 1 : 0, system.mode);
          return false;
        }
        settleFnRef.current(system.side, system.progress, system.mode);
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
      // A system back only opens a drawer from the main screen; over an open
      // drawer the legacy back delegate closes it.
      if (sessionOpenRef.current || rightOpenRef.current) return;
      // Only a drag that actually starts claims the system gesture; this is a
      // candidate until `onStart` confirms the direction.
      edgeRef.current = { side: edge === 'left' ? 'left' : 'right', progress: 0 };
    },
    onStart: (direction) => {
      if (systemRef.current) return;
      const start = gestureStart(direction, sessionOpenRef.current, rightOpenRef.current);
      if (!start) return;
      // A new drag supersedes a settle that is still animating.
      if (settleTimerRef.current !== null) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
        settleRef.current = null;
      }
      // A touch that began at an edge only claims the OPEN direction: left edge
      // with a rightward drag opens the left drawer, and vice versa.
      if (start.mode === 'open' && edgeRef.current && edgeRef.current.side !== start.side) {
        edgeRef.current = null;
      }
      if (start.mode === 'close') {
        edgeRef.current = null;
        clearTimeout(edgeTimerRef.current ?? undefined);
        edgeTimerRef.current = null;
      }
      const progress = start.mode === 'close' ? 1 : 0;
      gestureRef.current = { ...start, progress };
      setDrag({ ...start, progress, phase: 'drag' });
    },
    onMove: (dx) => {
      if (systemRef.current) return;
      const gesture = gestureRef.current;
      if (!gesture) return;
      gesture.progress = dragProgress(gesture.side, dx, gesture.mode);
      if (gesture.mode === 'open' && edgeRef.current && edgeRef.current.side === gesture.side) {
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
      settle(gesture.side, dragProgress(gesture.side, dx, gesture.mode), gesture.mode);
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
    settleFnRef.current(claim.side, 1, 'open');
    return true;
  }, []);

  // The right screen exists only while it is open or an opening drag is
  // previewing it; `usePresence` keeps its node alive for the exit.
  const rightActive = rightOpen || (drag?.mode === 'open' && drag.side === 'right');
  const rightPresence = usePresence(rightActive, OVERLAY_EXIT_MS);
  const { sessionScreen, rightScreen } = drawerChrome(sessionOpen, rightOpen, drag, rightPresence);

  return { swipeHandlers, sessionScreen, rightScreen, consumeEdgeBack };
}
