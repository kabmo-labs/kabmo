/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Approve all for this session" on omp RPC.
 *
 * omp's gate is a `select` whose labels are the answer parser's input, so the
 * server must answer with "Approve" itself once the operator opted out of the
 * dialog. Two parked gates and one ordinary question prove the scope: the gates
 * are released, the question is not.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { loadSessionApproveAll } from '@kabmo-labs/kabmo-session/approval';
import { makeHarness } from '@/server/lib/omp/rpc/session-commands-harness';
import {
  approveAllRpcDialogs,
  autoApproveRpcFrame,
  type RpcAutoApprovalHost,
} from '@/server/lib/omp/rpc/approval-all';
import type { AgentEvent } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';

const gate = (id: string, tool: string): Record<string, unknown> => ({
  type: 'extension_ui_request',
  id,
  method: 'select',
  title: `Allow tool: ${tool}`,
  options: ['Approve', 'Deny'],
});

const question: Record<string, unknown> = {
  type: 'extension_ui_request',
  id: 'ask-1',
  method: 'select',
  title: 'Which language?',
  options: ['Python', 'TypeScript'],
};

const planApproval: Record<string, unknown> = {
  type: 'extension_ui_request',
  id: 'plan-1',
  method: 'select',
  approval: true,
  planFilePath: '/tmp/refactor-plan.md',
  title: 'Approve plan "Refactor" and start implementation?',
  options: ['Approve and execute', 'Refine plan'],
};

beforeEach(async () => {
  await isolateDb();
});

afterEach(async () => {
  await releaseDb();
});

describe('RPC approve all', () => {
  test('answers every parked gate, leaves questions alone, and persists the choice', async () => {
    const h = makeHarness();
    h.pendingDialogs.push(gate('ui-1', 'bash'), question, gate('ui-2', 'read'));

    await approveAllRpcDialogs(h.host);

    expect(h.frames).toEqual([
      { type: 'extension_ui_response', id: 'ui-1', value: 'Approve' },
      { type: 'extension_ui_response', id: 'ui-2', value: 'Approve' },
    ]);
    expect(h.counters.resolvedDialogs).toEqual(['ui-1', 'ui-2']);
    expect(h.events).toEqual([
      { type: 'extension_ui_request', id: 'approve-all-ui-1', method: 'cancel', targetId: 'ui-1' },
      { type: 'extension_ui_request', id: 'approve-all-ui-2', method: 'cancel', targetId: 'ui-2' },
    ]);
    expect(h.pendingDialogs).toHaveLength(3);
    expect(h.host.autoApproveAll).toBe(true);
    expect(await loadSessionApproveAll('sess-1')).toBe(true);
  });

  test('a later gate is answered inside the child and never forwarded', () => {
    const h = makeHarness();
    const host = h.host as unknown as RpcAutoApprovalHost;
    host.autoApproveAll = true;

    expect(autoApproveRpcFrame(host, gate('ui-3', 'bash') as unknown as AgentEvent)).toBe(true);
    expect(h.frames).toEqual([{ type: 'extension_ui_response', id: 'ui-3', value: 'Approve' }]);
    expect(autoApproveRpcFrame(host, question as unknown as AgentEvent)).toBe(false);
  });

  test('a plan approval is never auto-approved by session approve-all', () => {
    const h = makeHarness();
    const host = h.host as unknown as RpcAutoApprovalHost;
    host.autoApproveAll = true;
    expect(autoApproveRpcFrame(host, planApproval as unknown as AgentEvent)).toBe(false);
    expect(h.frames).toEqual([]);
  });

  test('approve all leaves a parked plan approval untouched', async () => {
    const h = makeHarness();
    h.pendingDialogs.push(planApproval);
    await approveAllRpcDialogs(h.host);
    expect(h.frames).toEqual([]);
    expect(h.counters.resolvedDialogs).toEqual([]);
    expect(h.pendingDialogs).toEqual([planApproval]);
    expect(h.host.autoApproveAll).toBe(true);
  });

  test('a gate with no allow label still reaches the operator', () => {
    const h = makeHarness();
    const host = h.host as unknown as RpcAutoApprovalHost;
    host.autoApproveAll = true;
    const unusual = { ...gate('ui-4', 'bash'), options: ['Deny', 'Ask someone'] };

    expect(autoApproveRpcFrame(host, unusual as unknown as AgentEvent)).toBe(false);
    expect(h.frames).toEqual([]);
  });
});
