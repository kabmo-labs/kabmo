/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The prose column, per render style.
 *
 * The defect it pins is a visual one on a phone: `tui` draws a call as a status
 * line whose glyph sits at the row's `px-1` edge, but the answer carried
 * `px-3` — 8px right of the glyph on the phone and 4px left of it on desktop
 * (where the section also adds `mx-3`). One class, two misalignments.
 */

import { describe, expect, test } from 'bun:test';
import { proseInset, traceInset } from '@/shared/lib/chat/timeline/block-chrome';

describe('proseInset', () => {
  test('tui puts the answer on the tool row’s own edge, gutter included', () => {
    expect(proseInset('tui', true)).toBe('px-1');
    expect(proseInset('tui', false)).toBe('mx-3 px-1');
  });

  test('every framed style keeps the content column it already shares', () => {
    for (const mode of ['card', 'compact', 'trace', 'minimal'] as const) {
      expect(proseInset(mode, true)).toBe('px-3');
      expect(proseInset(mode, false)).toBe('px-3');
    }
  });

  test('trace still leaves the rail to `traceInset`, not to the prose padding', () => {
    expect(traceInset('trace', false)).toBe('ml-4');
    expect(proseInset('trace', false)).toBe('px-3');
  });
});
