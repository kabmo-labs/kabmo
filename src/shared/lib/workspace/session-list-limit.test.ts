/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  DEFAULT_SESSION_LIST_LIMIT,
  MAX_SESSION_LIST_LIMIT,
  MIN_SESSION_LIST_LIMIT,
  resolveSessionListLimit,
} from '@/shared/lib/workspace/session-list-limit';

describe('resolveSessionListLimit', () => {
  test('falls back to the shipped count for an absent or hostile value', () => {
    for (const value of [undefined, null, '20', Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveSessionListLimit(value)).toBe(DEFAULT_SESSION_LIST_LIMIT);
    }
  });

  test('clamps a count onto the range the sidebar can draw', () => {
    expect(resolveSessionListLimit(0)).toBe(MIN_SESSION_LIST_LIMIT);
    expect(resolveSessionListLimit(-5)).toBe(MIN_SESSION_LIST_LIMIT);
    expect(resolveSessionListLimit(MAX_SESSION_LIST_LIMIT + 1)).toBe(MAX_SESSION_LIST_LIMIT);
  });

  test('keeps a valid count and rounds a fractional one', () => {
    expect(resolveSessionListLimit(25)).toBe(25);
    expect(resolveSessionListLimit(7.6)).toBe(8);
  });
});
