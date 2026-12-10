/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The browser's sort state: a new column starts ascending, the same column
 * flips, and the listing keeps directories on top either way.
 */

import { describe, expect, test } from 'bun:test';

import { ordered, toggleSort } from './use-browser';
import type { FsEntry } from '../protocol';

function entry(name: string, kind: FsEntry['kind'], size = 0): FsEntry {
  return { name, kind, size, mtimeMs: null, mode: null };
}

describe('toggleSort', () => {
  test('a new key starts ascending', () => {
    expect(toggleSort({ key: 'name', direction: 'desc' }, 'size')).toEqual({ key: 'size', direction: 'asc' });
  });

  test('the same key flips', () => {
    expect(toggleSort({ key: 'size', direction: 'asc' }, 'size')).toEqual({ key: 'size', direction: 'desc' });
  });
});

describe('ordered', () => {
  test('directories stay first in both directions', () => {
    const rows = [entry('b.txt', 'file', 2), entry('dir', 'dir', 0), entry('a.txt', 'file', 1)];
    expect(ordered(rows, { key: 'size', direction: 'asc' }).map((row) => row.name)).toEqual(['dir', 'a.txt', 'b.txt']);
    expect(ordered(rows, { key: 'size', direction: 'desc' }).map((row) => row.name)).toEqual(['dir', 'b.txt', 'a.txt']);
  });
});
