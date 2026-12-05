/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';

import { SAFE_BOTTOM, safeBottom } from '@/client/lib/ui/safe-area';

/**
 * The bottom inset is ONE shared source, and every surface that can reach the
 * phone's bottom edge takes it through these two values. A caller that writes
 * `env(safe-area-inset-bottom)` itself clips behind the Android navigation bar
 * on the APK's WebView, where that env is 0.
 */
describe('safe-area bottom', () => {
  test('points at the shared CSS value', () => {
    expect(SAFE_BOTTOM).toBe('var(--kabmo-safe-bottom)');
  });

  test('a floor never replaces the system inset, it only raises it', () => {
    expect(safeBottom('0.75rem')).toBe('max(0.75rem, var(--kabmo-safe-bottom))');
    expect(safeBottom('1rem')).toBe('max(1rem, var(--kabmo-safe-bottom))');
  });
});
