/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Listing order and labels. The cases are the ones that made a listing read as
 * broken: folders buried under files, a size column that says "0 B" for a
 * folder, a descending sort that moves folders.
 */

import { describe, expect, test } from 'bun:test';

import { formatBytes, formatMtime, matchesFilter, sortEntries, tabTitle } from './format';
import type { FsEntry } from './protocol';

function entry(name: string, kind: FsEntry['kind'], size = 0, mtimeMs: number | null = null): FsEntry {
  return { name, kind, size, mtimeMs, mode: null };
}

describe('sortEntries', () => {
  const listing = [
    entry('b.txt', 'file', 200, 2000),
    entry('src', 'dir', 0, 3000),
    entry('a.txt', 'file', 100, 1000),
    entry('link', 'link', 0, 500),
  ];

  test('groups directories, then files, then links', () => {
    const sorted = sortEntries(listing, 'name', 'asc');
    expect(sorted.map((row) => row.name)).toEqual(['src', 'a.txt', 'b.txt', 'link']);
  });

  test('a descending key keeps the group order', () => {
    const sorted = sortEntries(listing, 'size', 'desc');
    expect(sorted.map((row) => row.name)).toEqual(['src', 'b.txt', 'a.txt', 'link']);
  });

  test('mtime sorts by the timestamp with null as zero', () => {
    const sorted = sortEntries(listing, 'mtime', 'asc');
    expect(sorted.map((row) => row.name)).toEqual(['src', 'a.txt', 'b.txt', 'link']);
  });
});

describe('labels', () => {
  test('bytes scale at 1024 and keep one decimal below ten', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(10 * 1024 * 1024)).toBe('10 MB');
  });

  test('no timestamp renders as empty, not 1970', () => {
    expect(formatMtime(null)).toBe('');
  });

  test('a tab falls back to the mount at the root', () => {
    expect(tabTitle('', 'prod')).toBe('prod');
    expect(tabTitle('src/app.ts', 'prod')).toBe('app.ts');
  });

  test('filter is case-insensitive and a blank query matches', () => {
    expect(matchesFilter('README.md', 'read')).toBe(true);
    expect(matchesFilter('README.md', '  ')).toBe(true);
    expect(matchesFilter('README.md', 'src')).toBe(false);
  });
});
