/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Todos topic for an ACP chat.
 *
 * Two failures this pins:
 *
 *  - a tool-only adapter (antigravity `update_steps`, opencode `todowrite`)
 *    sends no ACP plan, so the panel used to stay empty while the card showed
 *    the tasks — the reported "only omp has a panel";
 *  - a closed chat has no live process to read, so the last plan it published
 *    must come from `acp_plan_state`.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { SESSION_DATA_TOPICS } from '@/server/lib/realtime/topics/session-data.server';
import { sessionPlanTopic, sessionTodosTopic } from '@/shared/lib/realtime/protocol';
import { AcpPlanTracker } from '@kabmo-labs/kabmo-acp/control/acp-plan';
import {
  saveAcpPlanDocuments,
  saveAcpPlanEntries,
} from '@kabmo-labs/kabmo-acp/session-core/acp-plan-state.server';
import { claimHarness } from '@kabmo-labs/kabmo-harness/registry';
import { saveHarnessSession } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import { AcpFrameRecorder } from '@kabmo-labs/kabmo-acp/session-core/acp-frames.server';
import type { SessionTodosPayload } from '@kabmo-labs/kabmo-app-contracts/todo';
import type { SessionPlanPayload } from '@kabmo-labs/kabmo-app-contracts/plan';

function registry(): Map<string, unknown> {
  const bag = globalThis as unknown as { __ompSessions?: Map<string, unknown> };
  bag.__ompSessions ??= new Map();
  return bag.__ompSessions;
}

async function resolveTodos(sessionId: string): Promise<SessionTodosPayload> {
  const topic = sessionTodosTopic(sessionId);
  const descriptor = SESSION_DATA_TOPICS[sessionTodosTopic('')];
  return await descriptor(sessionId).resolve(topic) as SessionTodosPayload;
}

async function resolvePlan(sessionId: string): Promise<SessionPlanPayload> {
  const topic = sessionPlanTopic(sessionId);
  const descriptor = SESSION_DATA_TOPICS[sessionPlanTopic('')];
  return await descriptor(sessionId).resolve(topic) as SessionPlanPayload;
}

beforeEach(async () => {
  await isolateDb();
  registry().clear();
});

afterEach(async () => {
  registry().clear();
  await releaseDb();
});

describe('ACP Todos topic', () => {
  test('a live tool-only ACP session feeds the panel from its todo call', async () => {
    const plans = new AcpPlanTracker();
    plans.applyToolCall({
      sessionUpdate: 'tool_call',
      name: 'update_steps',
      rawInput: {
        steps: [
          { title: 'Verify account', status: 'done' },
          { title: 'Implement bot', status: 'pending' },
        ],
      },
    });
    const live = { harness: 'antigravity', sessionId: 'acp-live', plans };
    claimHarness(live as never, 'antigravity');
    registry().set('acp-live', live);

    const payload = await resolveTodos('acp-live');
    expect(payload.snapshot?.phases[0]?.tasks).toEqual([
      { content: 'Verify account', status: 'completed' },
      { content: 'Implement bot', status: 'pending' },
    ]);
    expect(payload.progress).toMatchObject({ total: 2, completed: 1, pending: 1 });
  });

  test('a closed ACP session reads the plan snapshot it last published', async () => {
    await saveHarnessSession({
      sessionId: 'acp-closed',
      harness: 'antigravity',
      agentSessionId: '',
      cwd: '/tmp',
    });
    await saveAcpPlanEntries('acp-closed', [
      { content: 'Verify account', status: 'completed' },
      { content: 'Implement bot', status: 'pending' },
    ]);

    const payload = await resolveTodos('acp-closed');
    expect(payload.snapshot?.phases[0]?.tasks).toEqual([
      { content: 'Verify account', status: 'completed' },
      { content: 'Implement bot', status: 'pending' },
    ]);
  });

  test('a pre-snapshot session rebuilds its list from recorded frames', async () => {
    await saveHarnessSession({
      sessionId: 'acp-legacy',
      harness: 'antigravity',
      agentSessionId: '',
      cwd: '/tmp',
    });
    const recorder = new AcpFrameRecorder(() => 'acp-legacy');
    recorder.record('session/update', {
      sessionId: 'acp-legacy',
      update: {
        sessionUpdate: 'tool_call',
        toolCallId: 'steps-1',
        name: 'update_steps',
        status: 'in_progress',
        rawInput: {
          steps: [
            { title: 'Download kit', status: 'done' },
            { title: 'Build game', status: 'done' },
            { title: 'Submit entry', status: 'pending' },
          ],
        },
      },
    });
    await recorder.flush();

    const payload = await resolveTodos('acp-legacy');
    expect(payload.snapshot?.phases[0]?.tasks).toEqual([
      { content: 'Download kit', status: 'completed' },
      { content: 'Build game', status: 'completed' },
      { content: 'Submit entry', status: 'pending' },
    ]);
  });

  test('a closed ACP session with no snapshot answers empty, not an error', async () => {
    await saveHarnessSession({
      sessionId: 'acp-empty',
      harness: 'opencode',
      agentSessionId: '',
      cwd: '/tmp',
    });

    const payload = await resolveTodos('acp-empty');
    expect(payload.snapshot).toBeNull();
    expect(payload.progress.total).toBe(0);
  });

  test('a live ACP markdown plan feeds the Plan panel', async () => {
    const plans = new AcpPlanTracker();
    plans.apply({
      sessionUpdate: 'plan_update',
      plan: { type: 'markdown', planId: 'plan-mode', content: '# Ship the parser\n\n1. verify\n2. merge' },
    });
    const live = { harness: 'claude', sessionId: 'acp-plan-live', plans };
    claimHarness(live as never, 'claude');
    registry().set('acp-plan-live', live);

    const payload = await resolvePlan('acp-plan-live');
    expect(payload.files[0]).toMatchObject({
      path: 'acp://plan-mode',
      title: 'Ship the parser',
    });
    expect(payload.current).toBe('acp://plan-mode');
    expect(payload.content).toContain('Ship the parser');
    expect(payload.truncated).toBe(false);
  });

  test('a closed ACP session reads the markdown plan it last published', async () => {
    await saveHarnessSession({
      sessionId: 'acp-plan-closed',
      harness: 'claude',
      agentSessionId: '',
      cwd: '/tmp',
    });
    await saveAcpPlanDocuments('acp-plan-closed', [{
      planId: 'plan-mode',
      content: '# Closed plan',
      updatedAt: 7,
    }]);

    const payload = await resolvePlan('acp-plan-closed');
    expect(payload.files[0]?.title).toBe('Closed plan');
    expect(payload.content).toContain('# Closed plan');
  });
});
