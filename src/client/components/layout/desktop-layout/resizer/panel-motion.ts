/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The close/open motion state of one panel.
 *
 * Kept out of `Panel` because the rule is a small contract with three facts:
 *
 * - A collapse is a WIDTH transition, not a display toggle. `min-width` and
 *   `max-width` clamp the used width the moment they change, so they are
 *   interpolated alongside the width and `max-width` is dropped while closed.
 *   Measured in Chromium: a 400px panel whose width, min and max all moved to
 *   0 read 0px at 60ms, while the same panel with only its width animated was
 *   still at 266px.
 * - `data-panel-collapsed` lands on the first frame (the separator walk reads
 *   it), but the floating card is only hidden once the motion has settled.
 * - Reduced motion finishes the toggle in the same frame, so a reader who asked
 *   for less motion never gets a 200ms layout animation.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { usePrefersReducedMotion } from '@/client/hooks/ui/media-query';

export interface PanelMotion {
  durationMs: number;
  /** The collapse/restore transition is running; the card must stay visible. */
  settling: boolean;
}

export function usePanelMotion(
  collapsed: boolean,
  defaultSize: number | string | undefined,
  transitionMs: number,
  filler: boolean,
): PanelMotion {
  const reducedMotion = usePrefersReducedMotion();
  const durationMs = reducedMotion ? 0 : transitionMs;
  const [settling, setSettling] = useState(false);
  const previous = useRef({ collapsed, defaultSize });
  const changed = previous.current.collapsed !== collapsed || previous.current.defaultSize !== defaultSize;
  previous.current = { collapsed, defaultSize };
  const initialized = useRef(false);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      return;
    }
    if (durationMs <= 0 || filler) {
      setSettling(false);
      return;
    }
    setSettling(true);
    const timer = setTimeout(() => setSettling(false), durationMs);
    return () => clearTimeout(timer);
  }, [collapsed, defaultSize, durationMs, filler]);

  return { durationMs, settling: changed ? durationMs > 0 && !filler : settling };
}
