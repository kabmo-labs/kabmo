/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';

import { collectProcessSubtree } from './tree';

describe('collectProcessSubtree', () => {
  test('walks children depth-first and dedupes shared descendants', () => {
    const children = new Map<number, number[]>([
      [1, [2, 3]],
      [2, [4]],
      [3, [4]],
      [4, [2]],
    ]);
    const collected = collectProcessSubtree([1, 1, 0, -1], (pid) => children.get(pid) ?? []);
    expect(collected.sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
  });

  test('a root without children is still included', () => {
    expect(collectProcessSubtree([42], () => [])).toEqual([42]);
  });
});
