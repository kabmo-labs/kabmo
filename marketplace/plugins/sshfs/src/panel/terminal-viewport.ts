/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Keep ghostty-web's viewport where the reader left it while output streams.
 *
 * ghostty-web's `writeInternal` snaps to the bottom on every write, so without
 * this a scrolled-back view or an in-progress selection was yanked away by the
 * next SSH chunk. The hold uses an absolute buffer row, not a distance from
 * the bottom, because appended lines change the distance.
 */

export function heldTop(input: {
  scrollback: number;
  viewportY: number;
  hasSelection: boolean;
  pointerHeld: boolean;
}): number | null {
  if (input.viewportY <= 0 && !input.hasSelection && !input.pointerHeld) return null;
  return input.scrollback - input.viewportY;
}

export function viewportYForTop(input: { scrollback: number; top: number }): number | null {
  const viewportY = input.scrollback - input.top;
  return viewportY > 0 ? viewportY : null;
}

export interface HoldableViewport {
  getScrollbackLength: () => number;
  getViewportY: () => number;
  hasSelection: () => boolean;
  scrollLines: (amount: number) => void;
}

/** Watch the press that starts a selection; release can land outside the panel. */
export function watchPointerPress(container: HTMLElement): { pointerHeld: boolean; stop: () => void } {
  const state = { pointerHeld: false };
  const press = (): void => {
    state.pointerHeld = true;
  };
  const release = (): void => {
    state.pointerHeld = false;
  };
  container.addEventListener('pointerdown', press, true);
  globalThis.addEventListener('pointerup', release);
  globalThis.addEventListener('pointercancel', release);
  return {
    get pointerHeld() {
      return state.pointerHeld;
    },
    stop() {
      container.removeEventListener('pointerdown', press, true);
      globalThis.removeEventListener('pointerup', release);
      globalThis.removeEventListener('pointercancel', release);
    },
  };
}

export function holdAcrossWrite(
  viewport: HoldableViewport,
  state: { pointerHeld: boolean },
  write: () => void,
): void {
  const top = heldTop({
    scrollback: viewport.getScrollbackLength(),
    viewportY: viewport.getViewportY(),
    hasSelection: viewport.hasSelection(),
    pointerHeld: state.pointerHeld,
  });
  write();
  if (top === null) return;
  const target = viewportYForTop({ scrollback: viewport.getScrollbackLength(), top });
  if (target === null) return;
  const delta = target - viewport.getViewportY();
  if (delta === 0) return;
  try {
    // ghostty-web: viewportY moves opposite to `amount`, so a positive delta needs a negative amount.
    viewport.scrollLines(-delta);
  } catch {
    // A disposed terminal has no WASM buffer.
  }
}
