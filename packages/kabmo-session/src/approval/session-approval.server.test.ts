/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Approve all" is scoped to one chat and must survive the child that took the
 * click: both transports resume this row before they can accept a prompt.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { getDb } from '@kabmo-labs/kabmo-db/lifecycle';
import {
  ensureSessionApprovalSchema,
  loadSessionApproveAll,
  saveSessionApproveAll,
} from './session-approval.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';

beforeEach(async () => {
  await isolateDb();
  await ensureSessionApprovalSchema(await getDb());
});

afterEach(async () => {
  await releaseDb();
});

describe('session approval state', () => {
  test('a chat starts without auto-approval', async () => {
    expect(await loadSessionApproveAll('chat-1')).toBe(false);
  });

  test('the decision is read back for the same chat, and only that one', async () => {
    await saveSessionApproveAll('chat-1');
    await saveSessionApproveAll('chat-1');
    expect(await loadSessionApproveAll('chat-1')).toBe(true);
    expect(await loadSessionApproveAll('chat-2')).toBe(false);
  });

  test('an empty id writes and reads nothing', async () => {
    await saveSessionApproveAll('');
    expect(await loadSessionApproveAll('')).toBe(false);
  });
});
