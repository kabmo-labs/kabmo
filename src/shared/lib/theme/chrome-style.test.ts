/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  CHROME_STYLE_WITHOUT_ATTRIBUTE,
  DEFAULT_CHROME_STYLE,
  DEFAULT_MOBILE_CHROME_STYLE,
  resolveChromeStyle,
  resolveMobileChromeStyle,
} from '@/shared/lib/theme/chrome-style';

describe('chrome style', () => {
  test('a value this build cannot draw falls to the shipping default', () => {
    expect(resolveChromeStyle('floating')).toBe('floating');
    expect(resolveChromeStyle('classic')).toBe('classic');
    expect(resolveChromeStyle(undefined)).toBe(DEFAULT_CHROME_STYLE);
    expect(resolveChromeStyle('nonsense')).toBe(DEFAULT_CHROME_STYLE);
  });

  test('the phone ships floating independently of the desktop', () => {
    expect(DEFAULT_MOBILE_CHROME_STYLE).toBe('floating');
    // One resolver for both settings: an unreadable phone value falls to the
    // SHARED default (which is classic); the phone's own default is applied by
    // the settings store, not by a second resolver.
    expect(resolveChromeStyle(undefined)).toBe(DEFAULT_CHROME_STYLE);
    // The phone has its own fallback: a missing/corrupt value is FLOATING,
    // not the desktop's classic.
    expect(resolveMobileChromeStyle(undefined)).toBe('floating');
    expect(resolveMobileChromeStyle('classic')).toBe('classic');
    expect(resolveMobileChromeStyle('nonsense')).toBe('floating');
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
