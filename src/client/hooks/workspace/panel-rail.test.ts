/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left dock's rail toggle and its closed geometry.
 *
 * These are the two facts the click depends on and cannot be checked by
 * rendering the column alone: a closed rail column must NOT be collapsed (or
 * the mark that closed it is gone), and the ACTIVE mark must toggle exactly
 * when the column is open. Every other click is a selection that also opens.
 */

import { describe, expect, test } from 'bun:test';
import {
  RAIL_ONLY_PANEL_WIDTH_PX,
  resolveLeftPanelCard,
  resolveRailClick,
} from '@/client/hooks/workspace/panel-rail';
import { ACTIVITY_BAR_WIDTH_PX } from '@/client/lib/ui/control-plate';
import { FLOATING_CARD_INSET_PX } from '@/shared/lib/workspace/floating-chrome';

describe('resolveRailClick', () => {
  test('the active view toggles only while the column is open', () => {
    expect(resolveRailClick({ panel: 'sessions', activePanel: 'sessions', open: true })).toBe('collapse');
    expect(resolveRailClick({ panel: 'sessions', activePanel: 'sessions', open: false })).toBe('select');
  });

  test('any other view is a selection, open or closed', () => {
    expect(resolveRailClick({ panel: 'git', activePanel: 'sessions', open: true })).toBe('select');
    expect(resolveRailClick({ panel: 'git', activePanel: 'sessions', open: false })).toBe('select');
  });
});

describe('resolveLeftPanelCard', () => {
  const open = { open: true, railMode: true, width: 414, minWidth: 250, maxWidth: 500 };

  test('a closed rail column is sized to the rail instead of collapsing', () => {
    const card = resolveLeftPanelCard({ ...open, open: false });
    expect(card.railOnly).toBe(true);
    // Not collapsed: `floating.css` hides a card inside a collapsed panel, and
    // that card IS the rail — the way back would vanish with it.
    expect(card.collapsed).toBe(false);
    expect(card.width).toBe(RAIL_ONLY_PANEL_WIDTH_PX);
    expect(card.minWidth).toBe(RAIL_ONLY_PANEL_WIDTH_PX);
    expect(card.maxWidth).toBe(RAIL_ONLY_PANEL_WIDTH_PX);
  });

  test('a rail column with no rail (tabs) still collapses to nothing', () => {
    const card = resolveLeftPanelCard({ ...open, open: false, railMode: false });
    expect(card.railOnly).toBe(false);
    expect(card.collapsed).toBe(true);
    expect(card.width).toBe(414);
  });

  test('an open column keeps its width and view-dependent floor', () => {
    const card = resolveLeftPanelCard(open);
    expect(card.railOnly).toBe(false);
    expect(card.collapsed).toBe(false);
    expect(card.width).toBe(414);
    expect(card.minWidth).toBe(250);
    expect(card.maxWidth).toBe(500);
  });

  test('a preview opens the column body at the view width, keeping the rail as its floor', () => {
    const card = resolveLeftPanelCard({ ...open, open: false, previewWidth: 320 });
    expect(card.railOnly).toBe(false);
    expect(card.collapsed).toBe(false);
    expect(card.width).toBe(320);
    // The floor stays the rail so leaving the card can shrink it back at once.
    expect(card.minWidth).toBe(RAIL_ONLY_PANEL_WIDTH_PX);
    expect(card.maxWidth).toBe(320);
  });

  test('a preview never opens a column that has no rail to hover', () => {
    const card = resolveLeftPanelCard({ ...open, open: false, railMode: false, previewWidth: 320 });
    expect(card.railOnly).toBe(false);
    expect(card.collapsed).toBe(true);
    expect(card.width).toBe(414);
  });

  test('the rail-only width is the rail plus the card chrome it sits in', () => {
    expect(RAIL_ONLY_PANEL_WIDTH_PX).toBe(ACTIVITY_BAR_WIDTH_PX + FLOATING_CARD_INSET_PX);
  });
});
