/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The right column's card geometry: what a closed column keeps on screen, and
 * what a rail hover preview adds to it.
 *
 * The preview is deliberately NOT an open: it takes the view's width, keeps the
 * rail as its floor (so leaving the card can shrink it back), and disappears
 * entirely when there is no rail to hover or when the panel is really open.
 */

import { describe, expect, test } from 'bun:test';
import { RAIL_ONLY_PANEL_WIDTH_PX } from '@/client/hooks/workspace/panel-rail';
import { resolveRightPanelCard } from '@/client/hooks/workspace/right-panel-card';

const base = {
  nav: 'rail' as const,
  sideShown: true,
  suppressed: false,
  shown: false,
  width: 420,
  minWidth: 200,
  maxWidth: 600,
};

describe('resolveRightPanelCard', () => {
  test('an open column keeps its width and floor', () => {
    const card = resolveRightPanelCard({ ...base, shown: true });
    expect(card.railVisible).toBe(true);
    expect(card.width).toBe(420);
    expect(card.minWidth).toBe(200);
    expect(card.maxWidth).toBe(600);
  });

  test('a closed rail column is the rail, not zero', () => {
    const card = resolveRightPanelCard(base);
    expect(card.railVisible).toBe(true);
    expect(card.width).toBe(RAIL_ONLY_PANEL_WIDTH_PX);
  });

  test('a preview widens the closed card, with the rail as its floor', () => {
    const card = resolveRightPanelCard({ ...base, previewWidth: 340 });
    expect(card.railVisible).toBe(true);
    expect(card.width).toBe(340);
    expect(card.minWidth).toBe(RAIL_ONLY_PANEL_WIDTH_PX);
    expect(card.maxWidth).toBe(340);
  });

  test('a hidden side previews from the window edge without a rail', () => {
    const hidden = resolveRightPanelCard({ ...base, sideShown: false, previewWidth: 340 });
    expect(hidden.railVisible).toBe(false);
    expect(hidden.width).toBe(340);
    expect(hidden.minWidth).toBe(0);
    expect(hidden.maxWidth).toBe(340);
  });

  test('a refused panel previews nothing', () => {
    const suppressed = resolveRightPanelCard({ ...base, suppressed: true, previewWidth: 340 });
    expect(suppressed.railVisible).toBe(false);
    expect(suppressed.width).toBe(0);
  });

  test('an open panel ignores a preview', () => {
    const card = resolveRightPanelCard({ ...base, shown: true, previewWidth: 340 });
    expect(card.width).toBe(420);
  });

  test('a hidden side or a suppressed panel has no rail, so it collapses to zero', () => {
    const hidden = resolveRightPanelCard({ ...base, sideShown: false });
    expect(hidden.railVisible).toBe(false);
    expect(hidden.width).toBe(0);

    const suppressed = resolveRightPanelCard({ ...base, suppressed: true });
    expect(suppressed.railVisible).toBe(false);
    expect(suppressed.width).toBe(0);
  });
});
