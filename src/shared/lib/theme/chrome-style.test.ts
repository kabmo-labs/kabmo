/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  CHROME_STYLE_WITHOUT_ATTRIBUTE,
  DEFAULT_CHROME_STYLE,
  resolveChromeStyle,
} from '@/shared/lib/theme/chrome-style';

describe('chrome style', () => {
  test('a value this build cannot draw falls to the shipping default', () => {
    expect(resolveChromeStyle('floating')).toBe('floating');
    expect(resolveChromeStyle('classic')).toBe('classic');
    expect(resolveChromeStyle(undefined)).toBe(DEFAULT_CHROME_STYLE);
    expect(resolveChromeStyle('nonsense')).toBe(DEFAULT_CHROME_STYLE);
  });

  test('classic is the state CSS paints with no attribute', () => {
    // The writer removes the attribute for this value, so `:root` (classic)
    // and a document carrying nothing are the same state.
    expect(CHROME_STYLE_WITHOUT_ATTRIBUTE).toBe('classic');
  });

  test('a fresh install ships floating, while classic is the absent attribute', () => {
    expect(DEFAULT_CHROME_STYLE).toBe('floating');
    expect(CHROME_STYLE_WITHOUT_ATTRIBUTE).toBe('classic');
  });
});
