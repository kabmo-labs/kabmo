/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import { authenticatedAccount, isAuthEnabled } from '@/server/lib/auth/guard';
import {
  createBudget,
  deleteBudget,
  evaluateBudgets,
  listBudgetAlerts,
  readBudgetFields,
} from '@/server/lib/usage/budget.server';

function accountIdOf(request: Request): string {
  return (isAuthEnabled() ? authenticatedAccount(request)?.id : undefined) ?? 'root';
}

const list: HandlerBinding = {
  method: 'GET',
  path: '/api/usage-budgets',
  handler: async ({ request }) => {
    const account = accountIdOf(request);
    const { statuses } = await evaluateBudgets(account);
    return json({ budgets: statuses, alerts: await listBudgetAlerts(account) }, { headers: { 'Cache-Control': 'no-store' } });
  },
};

const create: HandlerBinding = {
  method: 'POST',
  path: '/api/usage-budgets',
  handler: async ({ request }) => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json({ error: 'Expected a JSON object body' }, { status: 400 });
    }
    const fields = readBudgetFields(body as Record<string, unknown>);
    if (!fields.ok) return json({ error: fields.error }, { status: 400 });
    const account = accountIdOf(request);
    await createBudget(account, fields.value);
    const { statuses } = await evaluateBudgets(account);
    return json({ budgets: statuses, alerts: await listBudgetAlerts(account) });
  },
};

const evaluate: HandlerBinding = {
  method: 'POST',
  path: '/api/usage-budgets/evaluate',
  handler: async ({ request }) => {
    const account = accountIdOf(request);
    const result = await evaluateBudgets(account);
    return json({ budgets: result.statuses, alerts: await listBudgetAlerts(account), newAlerts: result.newAlerts });
  },
};

const remove: HandlerBinding = {
  method: 'DELETE',
  path: '/api/usage-budgets/:id',
  handler: async ({ request, params }) => {
    const id = params.id;
    if (!id) return json({ error: 'id is required' }, { status: 400 });
    const account = accountIdOf(request);
    const removed = await deleteBudget(account, id);
    if (!removed) return json({ error: 'Budget not found' }, { status: 404 });
    const { statuses } = await evaluateBudgets(account);
    return json({ budgets: statuses, alerts: await listBudgetAlerts(account) });
  },
};

export const budgetBindings: HandlerBinding[] = [list, create, evaluate, remove];
