/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The persisted facts, against a fake store: a stale session, a corrupt entry,
 * a draft over the cap, and a group list written by an older shape.
 */

import { describe, expect, test } from 'bun:test';

import {
  clearDraft,
  clearSession,
  DRAFT_MAX_CHARS,
  isSessionFresh,
  readCollapsedGroups,
  readDraft,
  readSession,
  SESSION_TTL_MS,
  writeCollapsedGroups,
  writeDraft,
  writeSession,
  type StorageLike,
} from './storage';

function fakeStorage(seed: Record<string, string> = {}): StorageLike & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('mount sessions', () => {
  test('a written session reads back and is fresh inside the window', () => {
    const storage = fakeStorage();
    writeSession('prod', 'src/app', 1_000, storage);
    const session = readSession('prod', storage);
    expect(session).toEqual({ path: 'src/app', at: 1_000 });
    expect(isSessionFresh(session, 1_000 + SESSION_TTL_MS - 1)).toBe(true);
  });

  test('an older session is stale, and a clock that moved backwards is not trusted', () => {
    const storage = fakeStorage();
    writeSession('prod', '', 1_000, storage);
    const session = readSession('prod', storage);
    expect(isSessionFresh(session, 1_000 + SESSION_TTL_MS)).toBe(false);
    expect(isSessionFresh(session, 500)).toBe(false);
  });

  test('a corrupt entry reads as no session rather than throwing', () => {
    const storage = fakeStorage({ 'sshfs:session:prod': '{not json' });
    expect(readSession('prod', storage)).toBeNull();
  });

  test('a malformed payload is refused field by field', () => {
    const storage = fakeStorage({ 'sshfs:session:prod': JSON.stringify({ path: 4, at: 'now' }) });
    expect(readSession('prod', storage)).toBeNull();
  });

  test('clearing a session removes it', () => {
    const storage = fakeStorage();
    writeSession('prod', 'a', 1, storage);
    clearSession('prod', storage);
    expect(readSession('prod', storage)).toBeNull();
  });

  test('mounts do not share a session key', () => {
    const storage = fakeStorage();
    writeSession('prod', 'a', 1, storage);
    writeSession('stage', 'b', 1, storage);
    expect(readSession('prod', storage)?.path).toBe('a');
    expect(readSession('stage', storage)?.path).toBe('b');
  });
});

describe('drafts', () => {
  test('a draft round-trips per mount and path', () => {
    const storage = fakeStorage();
    writeDraft('prod', 'src/app.ts', 'hello', storage);
    writeDraft('prod', 'README.md', 'other', storage);
    expect(readDraft('prod', 'src/app.ts', storage)).toBe('hello');
    expect(readDraft('prod', 'README.md', storage)).toBe('other');
  });

  test('an empty draft is a removal, not an empty entry', () => {
    const storage = fakeStorage();
    writeDraft('prod', 'a.txt', 'text', storage);
    writeDraft('prod', 'a.txt', '', storage);
    expect(readDraft('prod', 'a.txt', storage)).toBeNull();
  });

  test('a draft over the cap is refused instead of filling storage', () => {
    const storage = fakeStorage();
    writeDraft('prod', 'a.txt', 'x'.repeat(DRAFT_MAX_CHARS + 1), storage);
    expect(readDraft('prod', 'a.txt', storage)).toBeNull();
  });

  test('clearing drops it', () => {
    const storage = fakeStorage();
    writeDraft('prod', 'a.txt', 'text', storage);
    clearDraft('prod', 'a.txt', storage);
    expect(readDraft('prod', 'a.txt', storage)).toBeNull();
  });
});

describe('collapsed groups', () => {
  test('round-trip in order', () => {
    const storage = fakeStorage();
    writeCollapsedGroups(['SIT', 'Prod'], storage);
    expect(readCollapsedGroups(storage)).toEqual(['SIT', 'Prod']);
  });

  test('a shape written by another version is filtered, not trusted', () => {
    const storage = fakeStorage({ 'sshfs:collapsed-groups': JSON.stringify(['A', 3, null, 'B']) });
    expect(readCollapsedGroups(storage)).toEqual(['A', 'B']);
  });
});
