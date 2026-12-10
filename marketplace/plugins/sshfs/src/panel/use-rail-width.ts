/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The mounts rail's width: a draggable, keyboard-adjustable divider between the
 * mount list and the working area.
 *
 * The width is PIXELS, not a fraction: a mount name and a host are fixed-size
 * text, so a rail that shrank to 15% of a wide panel would still need the same
 * room. The value is remembered in `localStorage` under the plugin's own key —
 * it is a per-browser layout preference, the same class of fact as the host's
 * sidebar width, and nothing on the server has an opinion about it.
 */

import { useCallback, useEffect, useState } from 'preact/hooks';

/** Below this a mount's host line clips; above it the working area is lost. */
export const RAIL_MIN = 140;
export const RAIL_MAX = 460;
export const RAIL_DEFAULT = 192;
/** One keyboard step, so the divider is reachable without a pointer. */
export const RAIL_STEP = 16;

const STORAGE_KEY = 'sshfs:rail-width';

export function clampRailWidth(value: number): number {
  if (!Number.isFinite(value)) return RAIL_DEFAULT;
  return Math.min(RAIL_MAX, Math.max(RAIL_MIN, Math.round(value)));
}

/** A stored width, or the default when nothing usable was written. */
export function parseStoredWidth(raw: string | null): number {
  if (raw === null || raw.trim() === '') return RAIL_DEFAULT;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? clampRailWidth(parsed) : RAIL_DEFAULT;
}

export interface RailWidthHandle {
  width: number;
  /** Apply a width, clamped; persists it. */
  set: (width: number) => void;
  /** Begin a pointer drag from the divider; returns the detach. */
  startDrag: (event: PointerEvent) => void;
  /** Move by one keyboard step. */
  nudge: (direction: -1 | 1) => void;
  reset: () => void;
}

export function useRailWidth(): RailWidthHandle {
  const [width, setWidth] = useState(() => {
    try {
      return parseStoredWidth(localStorage.getItem(STORAGE_KEY));
    } catch {
      // A blocked storage API must not take the panel down with it.
      return RAIL_DEFAULT;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(width));
    } catch {
      // Remembering is a convenience; a refusal is not a failure.
    }
  }, [width]);

  const set = useCallback((next: number) => setWidth(clampRailWidth(next)), []);

  const startDrag = useCallback((event: PointerEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = width;
    const target = event.currentTarget as HTMLElement | null;
    target?.setPointerCapture?.(event.pointerId);
    const onMove = (moveEvent: PointerEvent) => setWidth(clampRailWidth(startWidth + moveEvent.clientX - startX));
    // `pointercancel` is the gesture being taken away (a blur, a touch turned
    // into a scroll); without it the divider keeps following the pointer.
    const stop = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', stop);
      document.removeEventListener('pointercancel', stop);
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', stop);
    document.addEventListener('pointercancel', stop);
  }, [width]);

  const nudge = useCallback((direction: -1 | 1) => setWidth((current) => clampRailWidth(current + direction * RAIL_STEP)), []);

  const reset = useCallback(() => setWidth(RAIL_DEFAULT), []);

  return { width, set, startDrag, nudge, reset };
}
