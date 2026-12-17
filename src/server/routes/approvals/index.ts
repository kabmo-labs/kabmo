/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import { authenticatedAccount, isAuthEnabled } from '@/server/lib/auth/guard';
import {
  createApprovalPolicy,
  deleteApprovalPolicy,
  listApprovalPolicies,
  readApprovalPolicyFields,
} from '@/server/lib/approvals/store.server';
import { evaluateApprovalPolicy } from '@/server/lib/approvals/policy.server';

function accountIdOf(request: Request): string {
  return (isAuthEnabled() ? authenticatedAccount(request)?.id : undefined) ?? 'root';
}

const list: HandlerBinding = {
  method: 'GET',
  path: '/api/approvals/policies',
  handler: async ({ request }) => json({ policies: await listApprovalPolicies(accountIdOf(request)) }),
};

const create: HandlerBinding = {
  method: 'POST',
  path: '/api/approvals/policies',
  handler: async ({ request }) => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json({ error: 'Expected a JSON object body' }, { status: 400 });
    }
    const fields = readApprovalPolicyFields(body as Record<string, unknown>);
    if (!fields.ok) return json({ error: fields.error }, { status: 400 });
    const policy = await createApprovalPolicy(accountIdOf(request), fields.value);
    return json({ policy, policies: await listApprovalPolicies(accountIdOf(request)) });
  },
};

const remove: HandlerBinding = {
  method: 'DELETE',
  path: '/api/approvals/policies/:id',
  handler: async ({ request, params }) => {
    const id = params.id;
    if (!id) return json({ error: 'id is required' }, { status: 400 });
    const removed = await deleteApprovalPolicy(accountIdOf(request), id);
    if (!removed) return json({ error: 'Policy not found' }, { status: 404 });
    return json({ policies: await listApprovalPolicies(accountIdOf(request)) });
  },
};

const test: HandlerBinding = {
  method: 'POST',
  path: '/api/approvals/policies/test',
  handler: async ({ request }) => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json({ error: 'Expected a JSON object body' }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const workspaceRoot = typeof input.workspaceRoot === 'string' ? input.workspaceRoot : '';
    const tool = typeof input.tool === 'string' ? input.tool : '';
    if (!workspaceRoot || !tool) return json({ error: 'workspaceRoot and tool are required' }, { status: 400 });
    const kind = input.kind === 'path' ? 'path' : input.kind === 'command' ? 'command' : 'any';
    const subject = typeof input.subject === 'string' ? input.subject : '';
    const decision = evaluateApprovalPolicy(await listApprovalPolicies(accountIdOf(request)), {
      workspaceRoot, tool, kind, subject,
    });
    return json({ decision });
  },
};

export const approvalPolicyBindings: HandlerBinding[] = [list, create, test, remove];
