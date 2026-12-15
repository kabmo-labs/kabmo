/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Approve all for this session" on ACP.
 *
 * The agent parks a turn on each `session/request_permission`, so the click has
 * to answer the requests already parked AND prevent the next ones from parking.
 * A dialog left behind would block its tool call after the user was told the
 * session would stop asking.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { loadSessionApproveAll } from '@kabmo-labs/kabmo-session/approval';
import { flushTicks, mountSession } from './session.test-util';
import type { AcpSession } from './session';

type RequestAnswer = { answered: boolean; result?: unknown };

interface ClientRequestSeam {
  onClientRequest: (id: string, method: string, params: Record<string, unknown>) => Promise<RequestAnswer>;
}

function parkPermission(session: AcpSession, id: string): Promise<RequestAnswer> {
  const seam = session as unknown as ClientRequestSeam;
  return seam.onClientRequest.call(session, id, 'session/request_permission', {
    sessionId: 'acp-1',
    toolCall: { toolCallId: `call-${id}`, title: 'Run build', kind: 'execute' },
    options: [
      { optionId: 'once', kind: 'allow_once' },
      { optionId: 'no', kind: 'reject_once' },
    ],
  });
}

beforeEach(async () => {
  await isolateDb();
});

afterEach(async () => {
  await releaseDb();
});

describe('ACP approve all', () => {
  test('releases parked approvals and answers later requests without a dialog', async () => {
    const { session, permissionAnswers } = mountSession();
    await parkPermission(session, '1');
    await parkPermission(session, '2');
    expect(session.getPendingUiDialogs()).toHaveLength(2);

    await session.send({ type: 'extension_ui_response', id: '1', approveAll: true });

    expect(permissionAnswers()).toEqual([
      { id: '1', result: { outcome: { outcome: 'selected', optionId: 'once' } } },
      { id: '2', result: { outcome: { outcome: 'selected', optionId: 'once' } } },
    ]);
    expect(session.getPendingUiDialogs()).toHaveLength(0);
    expect(session.permissions.approveAll).toBe(true);
    expect(await loadSessionApproveAll('acp-1')).toBe(true);

    const next = await parkPermission(session, '3');
    expect(next).toEqual({
      answered: true,
      result: { outcome: { outcome: 'selected', optionId: 'once' } },
    });
    expect(session.getPendingUiDialogs()).toHaveLength(0);
    await flushTicks(2);
  });

  test('the approval dialog is marked as a gate, not a question', async () => {
    const { session } = mountSession();
    await parkPermission(session, '4');
    expect(session.getPendingUiDialogs()[0]).toMatchObject({ approval: true, method: 'confirm' });
  });
});
