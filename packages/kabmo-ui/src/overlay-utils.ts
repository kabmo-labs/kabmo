/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** Shared dismissal for an overlay: Escape closes it while it is open. */
import { useEffect } from 'preact/hooks';

export function useEscape(open: boolean, close: () => void): void {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);
}

/**
 * Dismiss an anchored surface when a press starts outside it.
 *
 * `pointerdown` rather than `click`: a press that starts on the panel and is
 * released elsewhere is still a click inside, and a click that starts outside
 * may never reach the document as a `click` at all.
 */
export function useOutsideClick(
  open: boolean,
  ref: { current: HTMLElement | null },
  close: () => void,
): void {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, close, ref]);
}
