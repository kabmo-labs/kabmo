/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `session_message` is a subagent update, not an unknown variant.
 *
 * Claude publishes each message twice — the sender's outgoing view and the
 * recipient's incoming one. The handler must apply exactly one of them, or the
 * card is patched twice, and must not let the frame fall through to the mapper's
 * default branch (where it was silently dropped, leaving a child's answer
 * invisible: the child stream carried only a thought chunk).
 */

import { describe, expect, test } from 'bun:test';
import { AcpSubagents, type AcpSubagentRecord } from '@kabmo-labs/kabmo-acp/mapper/subagents';
import { AcpPlanTracker } from './acp-plan';
import { handleSessionNotification, type AcpNotificationHost } from './session-notifications';

function hostFor(subagents: AcpSubagents, frames: AcpSubagentRecord[]): AcpNotificationHost {
  return {
    sessionId: 'parent',
    subagents,
    subagentFrame: (record: AcpSubagentRecord) => { frames.push(record); },
  } as unknown as AcpNotificationHost;
}

/** A host that accepts turn frames; `sessionId: ''` keeps the snapshot write out. */
function planHost(plans: AcpPlanTracker): AcpNotificationHost {
  return {
    sessionId: '',
    plans,
    capabilities: {},
    acceptingFrames: () => true,
    mapUpdate: () => [],
    emit: () => {},
    subagents: new AcpSubagents(),
    subagentFrame: () => {},
  } as unknown as AcpNotificationHost;
}

const outbound = {
  sessionId: 'parent',
  update: {
    sessionUpdate: 'session_message',
    senderSessionId: 'parent',
    recipientSessionId: 'child-1',
    content: [{ type: 'text', text: 'Validate both JSON files' }],
  },
};

const inbound = {
  sessionId: 'child-1',
  update: {
    sessionUpdate: 'session_message',
    senderSessionId: 'parent',
    recipientSessionId: 'child-1',
    content: [{ type: 'text', text: 'Validate both JSON files' }],
  },
};

describe('ACP subagent session messages', () => {
  test('the outgoing view reaches the card instead of being dropped', () => {
    const subagents = new AcpSubagents();
    subagents.apply({ sessionId: 'child-1', title: 'Investigator' });
    const frames: AcpSubagentRecord[] = [];

    handleSessionNotification(hostFor(subagents, frames), 'session/update', outbound);

    expect(subagents.get('child-1')?.prompt).toBe('Validate both JSON files');
    expect(frames.map((record) => record.sessionId)).toEqual(['child-1']);
  });

  test('the incoming view of the same message is not a second patch', () => {
    const subagents = new AcpSubagents();
    subagents.apply({ sessionId: 'child-1', title: 'Investigator' });
    const frames: AcpSubagentRecord[] = [];

    handleSessionNotification(hostFor(subagents, frames), 'session/update', inbound);

    expect(frames).toEqual([]);
  });

  test('a non-session/update method is ignored', () => {
    const subagents = new AcpSubagents();
    subagents.apply({ sessionId: 'child-1' });
    const frames: AcpSubagentRecord[] = [];
    handleSessionNotification(hostFor(subagents, frames), 'session/other', outbound);
    expect(frames).toEqual([]);
  });

  test('a tool-only todo call reaches the Todos tracker', () => {
    const plans = new AcpPlanTracker();
    const host = planHost(plans);
    handleSessionNotification(host, 'session/update', {
      update: {
        sessionUpdate: 'tool_call',
        toolCallId: 'steps-1',
        name: 'update_steps',
        status: 'in_progress',
        rawInput: {
          steps: [
            { title: 'Verify account', status: 'done' },
            { title: 'Implement bot', status: 'pending' },
          ],
        },
      },
    });
    expect(plans.entries).toEqual([
      { content: 'Verify account', status: 'completed' },
      { content: 'Implement bot', status: 'pending' },
    ]);

    handleSessionNotification(host, 'session/update', {
      update: { sessionUpdate: 'tool_call_update', toolCallId: 'steps-1', status: 'completed' },
    });
    expect(plans.entries).toHaveLength(2);
  });

  test('a markdown plan reaches the Plan panel tracker', () => {
    const plans = new AcpPlanTracker();
    handleSessionNotification(planHost(plans), 'session/update', {
      update: {
        sessionUpdate: 'plan_update',
        plan: { type: 'markdown', planId: 'plan-mode', content: '# Plan the work' },
      },
    });
    expect(plans.documents[0]).toMatchObject({
      planId: 'plan-mode',
      content: '# Plan the work',
    });
    expect(plans.entries).toEqual([]);
  });
});
