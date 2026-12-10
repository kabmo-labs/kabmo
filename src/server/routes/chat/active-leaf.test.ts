/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which leaf a transcript read is scoped to.
 *
 * The distinction that matters is `null` versus `undefined`: `null` is omp's
 * "start of the conversation" and renders an EMPTY transcript, while
 * `undefined` keeps the file-order read. A live child that does not implement
 * `get_tree` answers with an empty payload, and treating that as `null` emptied
 * every reloaded session (the e2e wait card came back with no messages); only a
 * `?leafId=root` from the user's own tree move may say `null`.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import { resolveActiveLeaf } from '@/server/routes/chat/active-leaf';
import type { LiveSession } from '@/server/lib/omp/rpc/session-registry';

const SESSION_ID = 'spec-active-leaf';

/** A live omp session whose `get_tree` reply the case chooses. */
function seedSession(alive: boolean, reply: () => Promise<unknown>): void {
  const fake = {
    isAlive: () => alive,
    proc: { sendCommand: reply },
  };
  globalThis.__ompSessions ??= new Map();
  globalThis.__ompSessions.set(SESSION_ID, fake as unknown as LiveSession);
}

afterEach(() => {
  globalThis.__ompSessions?.delete(SESSION_ID);
});

describe('resolveActiveLeaf', () => {
  test('an explicit ?leafId= is used as given, root meaning no messages', async () => {
    expect(await resolveActiveLeaf(SESSION_ID, 'a7')).toBe('a7');
    expect(await resolveActiveLeaf(SESSION_ID, 'root')).toBeNull();
  });

  test('a named leaf from get_tree scopes the read', async () => {
    seedSession(true, async () => ({ leafId: 'b3' }));
    expect(await resolveActiveLeaf(SESSION_ID, null)).toBe('b3');
  });

  test('a reply with no leafId keeps file order, never an empty transcript', async () => {
    // The fixture's default answer to an unsupported command is `{}` — a child
    // that predates `get_tree`, which is exactly the reloaded-session case.
    seedSession(true, async () => ({}));
    expect(await resolveActiveLeaf(SESSION_ID, null)).toBeUndefined();
    seedSession(true, async () => ({ leafId: null }));
    expect(await resolveActiveLeaf(SESSION_ID, null)).toBeUndefined();
  });

  test('a failed or wedged command loop keeps file order', async () => {
    seedSession(true, async () => {
      throw new Error('timeout');
    });
    expect(await resolveActiveLeaf(SESSION_ID, null)).toBeUndefined();
  });

  test('no live session, or a dead one, is "no leaf known"', async () => {
    expect(await resolveActiveLeaf(SESSION_ID, null)).toBeUndefined();
    seedSession(false, async () => ({ leafId: 'b3' }));
    expect(await resolveActiveLeaf(SESSION_ID, null)).toBeUndefined();
  });
});
