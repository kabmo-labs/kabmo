/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import {
  createNtfyChannel,
  deleteExternalChannel,
  deletePushSubscription,
  ensureVapidFileMode,
  listExternalChannels,
  listPushSubscriptions,
  savePushSubscription,
} from '@/server/lib/notifications/push.server';
import { loadOrCreateVapidKeys } from '@/server/lib/notifications/push-crypto.server';

async function body(request: Request): Promise<Record<string, unknown> | null> {
  const parsed = await request.json().catch(() => null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
}

const getPush: HandlerBinding = {
  method: 'GET',
  path: '/api/notifications/push',
  handler: async () => {
    await ensureVapidFileMode();
    const keys = loadOrCreateVapidKeys();
    return json({
      publicKey: keys.publicKey,
      subscriptions: await listPushSubscriptions(),
      channels: await listExternalChannels(),
    }, { headers: { 'Cache-Control': 'no-store' } });
  },
};

const subscribe: HandlerBinding = {
  method: 'POST',
  path: '/api/notifications/push/subscribe',
  handler: async ({ request }) => {
    const input = await body(request);
    if (!input) return json({ error: 'Expected a JSON object body' }, { status: 400 });
    const result = await savePushSubscription({
      endpoint: input.endpoint,
      keys: input.keys,
      userAgent: input.userAgent ?? request.headers.get('user-agent') ?? '',
    });
    if (!result.ok) return json({ error: result.error }, { status: 400 });
    return json({ subscription: result.subscription, subscriptions: await listPushSubscriptions() });
  },
};

const unsubscribe: HandlerBinding = {
  method: 'POST',
  path: '/api/notifications/push/unsubscribe',
  handler: async ({ request }) => {
    const input = await body(request);
    if (!input || typeof input.endpoint !== 'string') return json({ error: 'endpoint is required' }, { status: 400 });
    const removed = await deletePushSubscription(input.endpoint);
    if (!removed) return json({ error: 'Subscription not found' }, { status: 404 });
    return json({ subscriptions: await listPushSubscriptions() });
  },
};

const createChannel: HandlerBinding = {
  method: 'POST',
  path: '/api/notifications/channels',
  handler: async ({ request }) => {
    const input = await body(request);
    if (!input) return json({ error: 'Expected a JSON object body' }, { status: 400 });
    const created = await createNtfyChannel({ url: input.url, topic: input.topic, token: input.token });
    if (!created.ok) return json({ error: created.error }, { status: 400 });
    return json({ channel: created.channel, channels: await listExternalChannels() });
  },
};

const removeChannel: HandlerBinding = {
  method: 'DELETE',
  path: '/api/notifications/channels/:id',
  handler: async ({ params }) => {
    const id = params.id;
    if (!id) return json({ error: 'id is required' }, { status: 400 });
    const removed = await deleteExternalChannel(id);
    if (!removed) return json({ error: 'Channel not found' }, { status: 404 });
    return json({ channels: await listExternalChannels() });
  },
};

export const pushNotificationBindings: HandlerBinding[] = [
  getPush,
  subscribe,
  unsubscribe,
  createChannel,
  removeChannel,
];
