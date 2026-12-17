/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import { authenticatedAccount, isAuthEnabled } from '@/server/lib/auth/guard';
import { createApiToken, listApiTokens, revokeApiToken } from '@/server/lib/automation/tokens.server';
import { createWebhook, deleteWebhook, listWebhookDeliveries, listWebhooks } from '@/server/lib/automation/webhooks.server';

function accountIdOf(request: Request): string {
  return (isAuthEnabled() ? authenticatedAccount(request)?.id : undefined) ?? 'root';
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const parsed = await request.json().catch(() => null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
}

const listTokens: HandlerBinding = {
  method: 'GET',
  path: '/api/automation/tokens',
  handler: async ({ request }) => json({ tokens: await listApiTokens(accountIdOf(request)) }),
};

const createToken: HandlerBinding = {
  method: 'POST',
  path: '/api/automation/tokens',
  handler: async ({ request }) => {
    const body = await readBody(request);
    if (!body) return json({ error: 'Expected a JSON object body' }, { status: 400 });
    const created = await createApiToken(accountIdOf(request), body);
    if (!created.ok) return json({ error: created.error }, { status: 400 });
    return json({ token: created.value.token, record: created.value.record, tokens: await listApiTokens(accountIdOf(request)) });
  },
};

const revokeToken: HandlerBinding = {
  method: 'DELETE',
  path: '/api/automation/tokens/:id',
  handler: async ({ request, params }) => {
    const id = params.id;
    if (!id) return json({ error: 'id is required' }, { status: 400 });
    const removed = await revokeApiToken(accountIdOf(request), id);
    if (!removed) return json({ error: 'Token not found' }, { status: 404 });
    return json({ tokens: await listApiTokens(accountIdOf(request)) });
  },
};

const listHooks: HandlerBinding = {
  method: 'GET',
  path: '/api/automation/webhooks',
  handler: async ({ request }) => json({
    webhooks: await listWebhooks(accountIdOf(request)),
    deliveries: await listWebhookDeliveries(accountIdOf(request)),
  }),
};

const createHook: HandlerBinding = {
  method: 'POST',
  path: '/api/automation/webhooks',
  handler: async ({ request }) => {
    const body = await readBody(request);
    if (!body) return json({ error: 'Expected a JSON object body' }, { status: 400 });
    const created = await createWebhook(accountIdOf(request), body);
    if (!created.ok) return json({ error: created.error }, { status: 400 });
    return json({
      secret: created.secret,
      subscription: created.subscription,
      webhooks: await listWebhooks(accountIdOf(request)),
    });
  },
};

const removeHook: HandlerBinding = {
  method: 'DELETE',
  path: '/api/automation/webhooks/:id',
  handler: async ({ request, params }) => {
    const id = params.id;
    if (!id) return json({ error: 'id is required' }, { status: 400 });
    const removed = await deleteWebhook(accountIdOf(request), id);
    if (!removed) return json({ error: 'Webhook not found' }, { status: 404 });
    return json({ webhooks: await listWebhooks(accountIdOf(request)) });
  },
};

export const automationBindings: HandlerBinding[] = [
  listTokens,
  createToken,
  revokeToken,
  listHooks,
  createHook,
  removeHook,
];
