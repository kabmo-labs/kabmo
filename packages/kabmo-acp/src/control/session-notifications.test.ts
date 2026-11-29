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
import { handleSessionNotification, type AcpNotificationHost } from './session-notifications';

function hostFor(subagents: AcpSubagents, frames: AcpSubagentRecord[]): AcpNotificationHost {
  return {
    sessionId: 'parent',
    subagents,
    subagentFrame: (record: AcpSubagentRecord) => { frames.push(record); },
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
});
