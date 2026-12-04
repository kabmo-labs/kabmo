/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The bounds behind the outline's vertical drag.
 *
 * Each case is a stored or dragged number that must not become a broken pane:
 * a height above what the panel holds, a value from before the bounds existed,
 * a panel that has not been measured yet (0), and a panel too short for the
 * floor. The component's own test drives the pointer; this one pins the
 * arithmetic both the pointer and the keyboard path share.
 */

import { describe, expect, test } from 'bun:test';
import {
  OUTLINE_DEFAULT_HEIGHT,
  OUTLINE_MAX_HEIGHT,
  OUTLINE_MIN_HEIGHT,
  OUTLINE_PANEL_RESERVE,
  clampOutlineHeight,
  outlineHeightCeiling,
} from '@/shared/lib/code/outline/resize';

describe('outlineHeightCeiling', () => {
  test('is the panel minus its chrome, capped at the absolute maximum', () => {
    expect(outlineHeightCeiling(OUTLINE_MAX_HEIGHT + OUTLINE_PANEL_RESERVE)).toBe(OUTLINE_MAX_HEIGHT);
    expect(outlineHeightCeiling(700)).toBe(500);
  });

  test('never falls below the floor, even in a panel that cannot hold it', () => {
    expect(outlineHeightCeiling(220)).toBe(OUTLINE_MIN_HEIGHT);
    expect(outlineHeightCeiling(0)).toBe(OUTLINE_MAX_HEIGHT);
    expect(outlineHeightCeiling(Number.NaN)).toBe(OUTLINE_MAX_HEIGHT);
  });
});

describe('clampOutlineHeight', () => {
  test('keeps a legal height', () => {
    expect(clampOutlineHeight(300, 500)).toBe(300);
  });

  test('raises below the floor and lowers above the ceiling', () => {
    expect(clampOutlineHeight(10, 500)).toBe(OUTLINE_MIN_HEIGHT);
    expect(clampOutlineHeight(900, 500)).toBe(500);
  });

  test('an unknown value becomes the default instead of NaN in a style', () => {
    expect(clampOutlineHeight(Number.NaN, 500)).toBe(OUTLINE_DEFAULT_HEIGHT);
    expect(clampOutlineHeight(240.4, 500)).toBe(240);
  });

  test('a ceiling below the floor still leaves a legal pane', () => {
    expect(clampOutlineHeight(400, 1)).toBe(OUTLINE_MIN_HEIGHT);
  });
});
