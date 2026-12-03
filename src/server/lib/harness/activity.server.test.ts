/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ACP row's activity clock: a frame boundary bumps `harness_sessions`
 * and republishes `sidebar:activity`, while a token chunk does neither.
 *
 * The defect this pins: an ACP agent writes no session file, and the only
 * stamp its row has is this table's `updated_at` — which used to move on
 * spawn/rename alone. A chat still streaming therefore kept the stamp it
 * spawned with and never rose above rows it had outrun.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { getDb } from '@kabmo-labs/kabmo-db/lifecycle';
import { onRealtimeSignal, clearRealtimeSignalListeners } from '@kabmo-labs/kabmo-realtime-signals';
import { saveHarnessSession } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import { isActivityEvent, noteAcpActivity } from '@/server/lib/harness/activity.server';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';

beforeEach(async () => {
  await isolateDb();
});

afterEach(async () => {
  clearRealtimeSignalListeners();
  await releaseDb();
});

/** A recorded chat whose stamp is old enough to move. */
async function recordedChat(sessionId: string): Promise<void> {
  await saveHarnessSession({ sessionId, harness: 'claude', agentSessionId: '', cwd: '/p' });
  await (await getDb()).run('UPDATE harness_sessions SET updated_at = 1 WHERE session_id = ?', [sessionId]);
}

async function stampOf(sessionId: string): Promise<number> {
  const row = (await (await getDb()).get(
    'SELECT updated_at FROM harness_sessions WHERE session_id = ?',
    [sessionId],
  )) as { updated_at: number };
  return row.updated_at;
}

describe('noteAcpActivity', () => {
  test('advances the row and republishes the activity topic', async () => {
    await recordedChat('chat-1');
    const signals: string[] = [];
    onRealtimeSignal((event) => signals.push(event.signal));

    await noteAcpActivity('chat-1');

    expect(await stampOf('chat-1')).toBeGreaterThan(1);
    expect(signals).toEqual(['sidebar-activity']);
  });

  test('an unrecorded session publishes nothing', async () => {
    const signals: string[] = [];
    onRealtimeSignal((event) => signals.push(event.signal));

    await noteAcpActivity('never-spawned');

    expect(signals).toEqual([]);
  });
});

describe('isActivityEvent', () => {
  test('counts transcript boundaries only, never a token chunk', () => {
    const frame = (type: string) => ({ type } as AgentEvent);
    expect(isActivityEvent(frame('user_turn'))).toBe(true);
    expect(isActivityEvent(frame('message_end'))).toBe(true);
    expect(isActivityEvent(frame('tool_execution_end'))).toBe(true);
    expect(isActivityEvent(frame('agent_end'))).toBe(true);
    // A chunk fires per token; the row's age is a boundary, not a character.
    expect(isActivityEvent(frame('message_update'))).toBe(false);
    expect(isActivityEvent(frame('tool_execution_update'))).toBe(false);
  });
});
