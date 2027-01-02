/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The viewport hold: scrolled-back, selected and pressed views survive a
 * streaming write instead of being snapped to the bottom.
 */

import { describe, expect, test } from 'bun:test';
import { heldTop, holdAcrossWrite, viewportYForTop, type HoldableViewport } from './terminal-viewport';

function viewport(initial: { scrollback: number; viewportY: number; selection: boolean }) {
  const state = { ...initial };
  const api: HoldableViewport = {
    getScrollbackLength: () => state.scrollback,
    getViewportY: () => state.viewportY,
    hasSelection: () => state.selection,
    scrollLines: (amount) => {
      state.viewportY = Math.max(0, Math.min(state.scrollback, state.viewportY - amount));
    },
  };
  return { state, api };
}

describe('heldTop', () => {
  test('follows output at the live bottom with nothing held', () => {
    expect(heldTop({ scrollback: 20, viewportY: 0, hasSelection: false, pointerHeld: false })).toBeNull();
  });

  test('holds a scrolled-back, selected or pressed view', () => {
    expect(heldTop({ scrollback: 20, viewportY: 5, hasSelection: false, pointerHeld: false })).toBe(15);
    expect(heldTop({ scrollback: 20, viewportY: 0, hasSelection: true, pointerHeld: false })).toBe(20);
    expect(heldTop({ scrollback: 20, viewportY: 0, hasSelection: false, pointerHeld: true })).toBe(20);
  });
});

describe('viewportYForTop', () => {
  test('round-trips a held row and clears at the bottom', () => {
    expect(viewportYForTop({ scrollback: 30, top: 15 })).toBe(15);
    expect(viewportYForTop({ scrollback: 30, top: 30 })).toBeNull();
  });
});

describe('holdAcrossWrite', () => {
  test('keeps the same buffer row on screen when output appends lines', () => {
    const { state, api } = viewport({ scrollback: 20, viewportY: 5, selection: false });
    holdAcrossWrite(api, { pointerHeld: false }, () => {
      state.scrollback += 8;
      state.viewportY = 0;
    });
    expect(state.viewportY).toBe(13);
  });

  test('leaves the live bottom alone', () => {
    const { state, api } = viewport({ scrollback: 20, viewportY: 0, selection: false });
    holdAcrossWrite(api, { pointerHeld: false }, () => {
      state.scrollback += 4;
      state.viewportY = 0;
    });
    expect(state.viewportY).toBe(0);
  });
});
