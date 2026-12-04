/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Whether a closing surface is still on screen, so it can animate out.
 *
 * Preact unmounts a node the moment its owner stops rendering it, which is why
 * every overlay in this app disappeared in one frame on close: the exit had no
 * DOM to paint. `usePresence` keeps the CALLER's node mounted for the exit
 * duration and reports `leaving`, so the caller can apply the exit class and
 * unmount only after it has run.
 *
 * Three rules are load-bearing:
 *
 * - **Enter is not a phase here.** It is a CSS animation on the node the caller
 *   renders (`presence-enter`), which runs exactly once when the element is
 *   inserted. A JS "entering" state that flips to "open" on the next frame is a
 *   race with the first paint and, on a freshly inserted node, may not animate
 *   at all.
 * - **Closing is a state, not a timer on the node.** `mounted` stays true from
 *   the render that closes until the exit duration elapses, so the caller keeps
 *   the node in the tree with its exit styles applied.
 * - **Reduced motion unmounts immediately.** An exit a reader asked not to see
 *   must not keep a focusable surface alive for 160ms.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { usePrefersReducedMotion } from '@/client/hooks/ui/media-query';

export interface Presence {
  /** The caller should render the node. True while open and while leaving. */
  mounted: boolean;
  /** The node is running its exit and should carry the leaving class. */
  leaving: boolean;
}

export function usePresence(open: boolean, exitMs: number): Presence {
  const reduced = usePrefersReducedMotion();
  const [mounted, setMounted] = useState(open);
  const mountedRef = useRef(mounted);
  mountedRef.current = mounted;

  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (!mountedRef.current) return;
    const duration = reduced ? 0 : exitMs;
    if (duration <= 0) {
      setMounted(false);
      return;
    }
    const timer = setTimeout(() => setMounted(false), duration);
    return () => clearTimeout(timer);
  }, [open, exitMs, reduced]);

  const leaving = mounted && !open;
  return { mounted: mounted || open, leaving };
}
