/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { truncateMiddle } from '@/shared/lib/ui/middle-ellipsis';

const byCodePoint = (value: string): number => Array.from(value).length;

describe('truncateMiddle', () => {
  test('leaves a label that fits untouched', () => {
    const result = truncateMiddle('long-prefix-file-name.ts', 24, byCodePoint);
    expect(result).toEqual({ text: 'long-prefix-file-name.ts', truncated: false });
  });

  test('keeps both ends and puts the ellipsis in the middle', () => {
    const result = truncateMiddle('long-prefix-file-name.ts', 15, byCodePoint);
    expect(result).toEqual({ text: 'long-pr…name.ts', truncated: true });
  });

  test('gives the suffix the odd character so extensions survive', () => {
    const result = truncateMiddle('long-prefix-file-name.ts', 14, byCodePoint);
    expect(result.text).toBe('long-p…name.ts');
  });

  test('does not split a surrogate pair at either end', () => {
    const result = truncateMiddle('😀ab😀', 3, byCodePoint);
    expect(result).toEqual({ text: '😀…😀', truncated: true });
  });

  test('falls back to the ellipsis when no character fits beside it', () => {
    const result = truncateMiddle('alpha.ts', 1, byCodePoint);
    expect(result).toEqual({ text: '…', truncated: true });
  });

  test('leaves the text untouched without a positive measured width', () => {
    const result = truncateMiddle('alpha.ts', 0, byCodePoint);
    expect(result).toEqual({ text: 'alpha.ts', truncated: false });
  });
});
