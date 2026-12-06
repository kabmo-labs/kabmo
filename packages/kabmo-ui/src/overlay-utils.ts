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
