/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Workspace approval rules against one request. The repo rule is the one with
 * a shipped defect: a request that named no repo skipped the check and was
 * approved by a rule written for one repo, and neither live caller passes a
 * repo — so every repo rule applied to the whole workspace.
 */

import { describe, expect, test } from 'bun:test';
import { evaluateApprovalPolicy, type ApprovalPolicy, type ApprovalRequest } from '@/server/lib/approvals/policy.server';

function rule(overrides: Partial<ApprovalPolicy> = {}): ApprovalPolicy {
  return {
    id: 'rule-1',
    accountId: 'account-a',
    workspaceRoot: '/work',
    repo: '',
    tool: 'bash',
    decision: 'allow',
    matchKind: 'any',
    pattern: '',
    harness: null,
    createdAt: 0,
    lastUsedAt: null,
    ...overrides,
  };
}

const bash: ApprovalRequest = { workspaceRoot: '/work', tool: 'bash', kind: 'command', subject: 'rm -rf tmp' };

describe('evaluateApprovalPolicy repo scoping', () => {
  test('a rule for the whole workspace answers anywhere in it', () => {
    expect(evaluateApprovalPolicy([rule()], bash)).toBe('allow');
    expect(evaluateApprovalPolicy([rule()], { ...bash, repo: 'backend' })).toBe('allow');
  });

  test('a rule scoped to one repo answers only inside that repo', () => {
    const scoped = [rule({ repo: 'backend' })];
    expect(evaluateApprovalPolicy(scoped, { ...bash, repo: 'backend' })).toBe('allow');
    expect(evaluateApprovalPolicy(scoped, { ...bash, repo: 'backend/api' })).toBe('allow');
    expect(evaluateApprovalPolicy(scoped, { ...bash, repo: 'frontend' })).toBe('ask');
  });

  test('a request that names no repo is not approved by a repo-scoped rule', () => {
    expect(evaluateApprovalPolicy([rule({ repo: 'backend' })], bash)).toBe('ask');
  });

  test('a repo-scoped deny rule still refuses a request that names no repo', () => {
    const deny = [rule({ repo: 'backend', decision: 'deny' })];
    expect(evaluateApprovalPolicy(deny, bash)).toBe('ask');
    expect(evaluateApprovalPolicy(deny, { ...bash, repo: 'backend' })).toBe('deny');
  });

  test('a rule for another workspace root never answers', () => {
    expect(evaluateApprovalPolicy([rule({ workspaceRoot: '/elsewhere' })], bash)).toBe('ask');
  });
});
