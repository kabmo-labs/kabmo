/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The rail's width rules: what a stored value may become, and what a drag may
 * produce. Both are clamped, because a rail narrower than its host line clips
 * and one wider than the panel leaves no working area.
 */

import { describe, expect, test } from 'bun:test';

import { clampRailWidth, parseStoredWidth, RAIL_DEFAULT, RAIL_MAX, RAIL_MIN } from './use-rail-width';

describe('clampRailWidth', () => {
  test('keeps a value inside the range', () => {
    expect(clampRailWidth(200)).toBe(200);
    expect(clampRailWidth(RAIL_MIN - 40)).toBe(RAIL_MIN);
    expect(clampRailWidth(RAIL_MAX + 40)).toBe(RAIL_MAX);
  });

  test('rounds a fractional drag position', () => {
    expect(clampRailWidth(210.6)).toBe(211);
  });

  test('a non-finite value falls back to the default', () => {
    expect(clampRailWidth(Number.NaN)).toBe(RAIL_DEFAULT);
    expect(clampRailWidth(Number.POSITIVE_INFINITY)).toBe(RAIL_DEFAULT);
  });
});

describe('parseStoredWidth', () => {
  test('nothing stored reads as the default', () => {
    expect(parseStoredWidth(null)).toBe(RAIL_DEFAULT);
    expect(parseStoredWidth('')).toBe(RAIL_DEFAULT);
    expect(parseStoredWidth('   ')).toBe(RAIL_DEFAULT);
  });

  test('garbage reads as the default rather than NaN', () => {
    expect(parseStoredWidth('wide')).toBe(RAIL_DEFAULT);
    expect(parseStoredWidth('NaN')).toBe(RAIL_DEFAULT);
  });

  test('a stored value is clamped, so a hand-edited file cannot break layout', () => {
    expect(parseStoredWidth('260')).toBe(260);
    expect(parseStoredWidth('10')).toBe(RAIL_MIN);
    expect(parseStoredWidth('9999')).toBe(RAIL_MAX);
  });
});
