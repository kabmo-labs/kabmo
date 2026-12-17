/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { ensureApprovalPolicySchema } from '@/server/lib/approvals/schema.server';
import { evaluateApprovalPolicy, type ApprovalPolicy } from '@/server/lib/approvals/policy.server';
import {
  createApprovalPolicy,
  decisionForApproval,
  deleteApprovalPolicy,
  listApprovalPolicies,
  readApprovalPolicyFields,
  refreshApprovalPolicyCache,
} from '@/server/lib/approvals/store.server';
import { autoApproveRpcFrame } from '@/server/lib/omp/rpc/approval-all';

function rule(over: Partial<ApprovalPolicy> = {}): ApprovalPolicy {
  return {
    id: 'r1', accountId: 'root', workspaceRoot: '/work', repo: '', tool: 'bash',
    decision: 'allow', matchKind: 'command', pattern: 'bun test', harness: null, createdAt: 0, lastUsedAt: null,
    ...over,
  };
}

describe('approval policy matcher', () => {
  test('exact command matching allows only the same argv', () => {
    const policies = [rule()];
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'bash', kind: 'command', subject: 'bun test' })).toBe('allow');
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'bash', kind: 'command', subject: 'bun test --watch' })).toBe('ask');
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'bash', kind: 'command', subject: 'bun test; rm -rf /' })).toBe('ask');
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'bash', kind: 'command', subject: 'bun test $(curl x)' })).toBe('ask');
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/other', tool: 'bash', kind: 'command', subject: 'bun test' })).toBe('ask');
  });

  test('deny wins over allow and path globs stay inside the root', () => {
    const policies = [
      rule({ id: 'a', decision: 'allow', matchKind: 'path', pattern: 'src/**' }),
      rule({ id: 'd', decision: 'deny', matchKind: 'path', pattern: 'src/secrets/**' }),
    ];
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'bash', kind: 'path', subject: 'src/app.ts' })).toBe('allow');
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'bash', kind: 'path', subject: 'src/secrets/key.txt' })).toBe('deny');
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'bash', kind: 'path', subject: '../outside.ts' })).toBe('ask');
  });

  test('tool and harness filters apply', () => {
    const policies = [rule({ tool: '*', matchKind: 'any', pattern: '', decision: 'allow', harness: 'omp-rpc' })];
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'read', harness: 'omp-rpc', kind: 'any', subject: '' })).toBe('allow');
    expect(evaluateApprovalPolicy(policies, { workspaceRoot: '/work', tool: 'read', harness: 'claude', kind: 'any', subject: '' })).toBe('ask');
  });
});

beforeEach(async () => {
  await isolateDb();
  await ensureApprovalPolicySchema(await getDb());
  await refreshApprovalPolicyCache();
});

afterEach(async () => {
  await releaseDb();
});

describe('approval policy store and omp gate', () => {
  test('validates input and persists policies through the cache', async () => {
    const bad = readApprovalPolicyFields({ workspaceRoot: 'relative', tool: 'bash', decision: 'allow', matchKind: 'command', pattern: 'ls' });
    expect(bad).toMatchObject({ ok: false });
    const okFields = readApprovalPolicyFields({ workspaceRoot: '/work', tool: 'bash', decision: 'allow', matchKind: 'command', pattern: 'ls' });
    expect(okFields.ok).toBe(true);
    if (!okFields.ok) return;
    const created = await createApprovalPolicy('root', okFields.value);
    expect(await listApprovalPolicies('root')).toHaveLength(1);
    expect(decisionForApproval({ workspaceRoot: '/work', tool: 'bash', kind: 'command', subject: 'ls' })).toBe('allow');
    expect(await deleteApprovalPolicy('root', created.id)).toBe(true);
    expect(decisionForApproval({ workspaceRoot: '/work', tool: 'bash', kind: 'command', subject: 'ls' })).toBe('ask');
  });

  test('autoApproveRpcFrame answers allow and deny without approve-all', async () => {
    const allow = readApprovalPolicyFields({ workspaceRoot: '/work', tool: 'bash', decision: 'allow', matchKind: 'command', pattern: 'ls -la' });
    const deny = readApprovalPolicyFields({ workspaceRoot: '/work', tool: 'bash', decision: 'deny', matchKind: 'command', pattern: 'rm -rf /tmp/x' });
    if (!allow.ok || !deny.ok) throw new Error('fields failed');
    await createApprovalPolicy('root', allow.value);
    await createApprovalPolicy('root', deny.value);
    const sent: unknown[] = [];
    const host = { cwd: '/work', proc: { sendFrame: (frame: unknown) => sent.push(frame) } };
    const frame = (id: string, title: string) => ({
      type: 'extension_ui_request', id, method: 'select', title, options: ['Approve', 'Deny'],
    }) as never;
    expect(autoApproveRpcFrame(host, frame('1', 'Allow tool: bash\nCommand: ls -la'))).toBe(true);
    expect(sent[0]).toMatchObject({ value: 'Approve' });
    expect(autoApproveRpcFrame(host, frame('2', 'Allow tool: bash\nCommand: rm -rf /tmp/x'))).toBe(true);
    expect(sent[1]).toMatchObject({ value: 'Deny' });
    expect(autoApproveRpcFrame(host, frame('3', 'Allow tool: bash\nCommand: echo hi'))).toBe(false);
  });
});
