/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { randomUUID } from 'node:crypto';
import { getDb } from '@/server/db.server';
import {
  evaluateApprovalPolicy,
  type ApprovalPolicy,
  type ApprovalRequest,
  type PolicyDecision,
  type PolicyMatchKind,
} from '@/server/lib/approvals/policy.server';

interface PolicyRow {
  id: string;
  account_id: string;
  workspace_root: string;
  repo: string;
  tool: string;
  decision: string;
  match_kind: string;
  pattern: string;
  harness: string | null;
  created_at: number;
  last_used_at: number | null;
}

function toPolicy(row: PolicyRow): ApprovalPolicy {
  return {
    id: row.id,
    accountId: row.account_id,
    workspaceRoot: row.workspace_root,
    repo: row.repo,
    tool: row.tool,
    decision: row.decision === 'deny' ? 'deny' : row.decision === 'allow' ? 'allow' : 'ask',
    matchKind: row.match_kind === 'path' ? 'path' : row.match_kind === 'any' ? 'any' : 'command',
    pattern: row.pattern,
    harness: row.harness,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __kabmoApprovalPolicyCache: ApprovalPolicy[] | undefined;
}

/** Reload the synchronous decision cache from SQLite. */
export async function refreshApprovalPolicyCache(): Promise<ApprovalPolicy[]> {
  try {
    const db = await getDb();
    const rows = (await db.all(
      'SELECT id, account_id, workspace_root, repo, tool, decision, match_kind, pattern, harness, created_at, last_used_at FROM approval_policies ORDER BY created_at DESC',
    )) as PolicyRow[];
    globalThis.__kabmoApprovalPolicyCache = rows.map(toPolicy);
  } catch {
    globalThis.__kabmoApprovalPolicyCache = globalThis.__kabmoApprovalPolicyCache ?? [];
  }
  return globalThis.__kabmoApprovalPolicyCache;
}

export function cachedApprovalPolicies(): ApprovalPolicy[] {
  return globalThis.__kabmoApprovalPolicyCache ?? [];
}

/** Synchronous policy decision for live gate paths (omp/ACP). */
export function decisionForApproval(request: ApprovalRequest): PolicyDecision {
  return evaluateApprovalPolicy(cachedApprovalPolicies(), request);
}

export async function listApprovalPolicies(accountId: string): Promise<ApprovalPolicy[]> {
  const db = await getDb();
  const rows = (await db.all(
    'SELECT id, account_id, workspace_root, repo, tool, decision, match_kind, pattern, harness, created_at, last_used_at FROM approval_policies WHERE account_id = ? ORDER BY created_at DESC',
    [accountId],
  )) as PolicyRow[];
  return rows.map(toPolicy);
}

export interface ApprovalPolicyFields {
  workspaceRoot: string;
  repo: string;
  tool: string;
  decision: PolicyDecision;
  matchKind: PolicyMatchKind;
  pattern: string;
  harness: string | null;
}

export function readApprovalPolicyFields(input: Record<string, unknown>): { ok: true; value: ApprovalPolicyFields } | { ok: false; error: string } {
  const workspaceRoot = typeof input.workspaceRoot === 'string' ? input.workspaceRoot.trim() : '';
  if (!workspaceRoot || !workspaceRoot.startsWith('/')) return { ok: false, error: 'workspaceRoot must be an absolute path' };
  const tool = typeof input.tool === 'string' ? input.tool.trim() : '';
  if (!tool) return { ok: false, error: 'tool is required' };
  const decision = input.decision;
  if (decision !== 'allow' && decision !== 'deny' && decision !== 'ask') {
    return { ok: false, error: 'decision must be allow, deny or ask' };
  }
  const matchKind = input.matchKind;
  if (matchKind !== 'command' && matchKind !== 'path' && matchKind !== 'any') {
    return { ok: false, error: 'matchKind must be command, path or any' };
  }
  const pattern = typeof input.pattern === 'string' ? input.pattern.trim() : '';
  if (matchKind !== 'any' && !pattern) return { ok: false, error: 'pattern is required unless matchKind is any' };
  return {
    ok: true,
    value: {
      workspaceRoot,
      repo: typeof input.repo === 'string' ? input.repo.trim() : '',
      tool,
      decision,
      matchKind,
      pattern,
      harness: typeof input.harness === 'string' && input.harness.trim() ? input.harness.trim() : null,
    },
  };
}

export async function createApprovalPolicy(accountId: string, fields: ApprovalPolicyFields): Promise<ApprovalPolicy> {
  const db = await getDb();
  const id = randomUUID();
  const now = Date.now();
  await db.run(
    `INSERT INTO approval_policies (id, account_id, workspace_root, repo, tool, decision, match_kind, pattern, harness, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, accountId, fields.workspaceRoot, fields.repo, fields.tool, fields.decision, fields.matchKind, fields.pattern, fields.harness, now],
  );
  await refreshApprovalPolicyCache();
  return { id, accountId, ...fields, createdAt: now, lastUsedAt: null };
}

export async function deleteApprovalPolicy(accountId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('DELETE FROM approval_policies WHERE id = ? AND account_id = ?', [id, accountId]);
  await refreshApprovalPolicyCache();
  return (result.changes ?? 0) > 0;
}
