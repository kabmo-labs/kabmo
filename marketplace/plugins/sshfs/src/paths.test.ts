/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Path rules — the boundary every remote operation crosses.
 *
 * A `joinRemote` that lets one `..` through hands `/etc` to `open`, so these
 * cases name the inputs an attacker or an ordinary typo produces.
 */

import { describe, expect, test } from 'bun:test';

import { childOf, displayPath, isBinaryBytes, joinRemote, nameOf, normalizeRelative, parentOf, safeRelative } from './paths';

describe('normalizeRelative', () => {
  test('strips a leading slash and empty segments', () => {
    expect(normalizeRelative('/src//app.ts')).toBe('src/app.ts');
    expect(normalizeRelative('src/./app.ts')).toBe('src/app.ts');
  });

  test('throws on traversal instead of clamping', () => {
    expect(() => normalizeRelative('../etc')).toThrow('traverse');
    expect(() => normalizeRelative('a/../../b')).toThrow('traverse');
  });

  test('throws on a backslash and NUL', () => {
    expect(() => normalizeRelative('a\\b')).toThrow();
    expect(() => normalizeRelative('a\u0000b')).toThrow();
  });

  test('reports instead of throwing for a caller that needs a value', () => {
    expect(safeRelative('../x').ok).toBe(false);
    expect(safeRelative('x/y').ok).toBe(true);
  });
});

describe('joinRemote', () => {
  test('joins under the root without a doubled slash', () => {
    expect(joinRemote('/srv/app', 'src/main.ts')).toBe('/srv/app/src/main.ts');
    expect(joinRemote('/srv/app/', 'src/main.ts')).toBe('/srv/app/src/main.ts');
  });

  test('the root itself stays absolute', () => {
    expect(joinRemote('/', '')).toBe('/');
    expect(joinRemote('/srv/app', '')).toBe('/srv/app');
  });
});

describe('parents and names', () => {
  test('the root has no parent and no name', () => {
    expect(parentOf('')).toBe('');
    expect(nameOf('')).toBe('');
    expect(displayPath('')).toBe('/');
  });

  test('a nested path splits at the last slash', () => {
    expect(parentOf('a/b/c.ts')).toBe('a/b');
    expect(nameOf('a/b/c.ts')).toBe('c.ts');
    expect(childOf('a/b', 'c.ts')).toBe('a/b/c.ts');
    expect(displayPath('a/b')).toBe('/a/b');
  });
});

describe('isBinaryBytes', () => {
  test('a NUL within the sniff window is binary', () => {
    expect(isBinaryBytes(new Uint8Array([65, 0, 66]))).toBe(true);
  });

  test('UTF-8 text without NUL is text, even when multi-byte', () => {
    expect(isBinaryBytes(new TextEncoder().encode('héllo — ok'))).toBe(false);
  });

  test('a NUL after the sniff window is not read', () => {
    const bytes = new Uint8Array(9000).fill(65);
    bytes[8500] = 0;
    expect(isBinaryBytes(bytes)).toBe(false);
  });
});
