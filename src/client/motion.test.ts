/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { readClientCss } from '@/test-support/glass-css';
import { OVERLAY_ENTER_MS, OVERLAY_EXIT_MS, PANEL_EASING, PANEL_TRANSITION_MS } from '@/shared/lib/ui/motion';

/**
 * The CSS half of the motion table.
 *
 * The durations exist in two places by necessity — a TS timer and a stylesheet
 * the browser reads before any JS runs — so this case is the seam that keeps
 * them from drifting. It also holds the reduced-motion contract: a reader who
 * asked for less motion must not get a 160ms fade from the classes that the
 * components apply unconditionally.
 */
describe('motion contract', () => {
  test('the overlay and panel durations are the ones the stylesheet states', async () => {
    const css = await readClientCss('tailwind.css');
    expect(css).toContain(`--presence-enter: ${OVERLAY_ENTER_MS}ms`);
    expect(css).toContain(`--presence-exit: ${OVERLAY_EXIT_MS}ms`);
    expect(css).toContain(`--panel-motion: ${PANEL_TRANSITION_MS}ms`);
    // The panel easing is a literal in both the TS constant and the keyframe.
    expect(css).toContain(PANEL_EASING);
  });

  test('every presence class drops its motion under prefers-reduced-motion', async () => {
    const css = await readClientCss('tailwind.css');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('.presence-enter');
    expect(reduced).toContain('.presence-fade');
    expect(reduced).toContain('.presence-leaving');
  });
});
