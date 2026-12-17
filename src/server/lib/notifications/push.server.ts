/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Web Push (RFC 8291 aes128gcm + VAPID) and one external channel (ntfy).
 *
 * VAPID keys live in `<dataDir>/vapid.json` with mode 0600 — never in
 * `app_settings`, which is injected into the page. Payloads carry only the
 * notification's title/body/kind/session id, never prompts or transcripts.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { chmod } from 'node:fs/promises';
import { getDb } from '@/server/db.server';
import { onNotificationEvent } from '@/server/lib/notifications/feed.server';
import type { NotificationEvent } from '@/shared/lib/notifications/events';

import {
  encryptWebPushPayload,
  loadOrCreateVapidKeys,
  vapidAuthorization,
  vapidPath,
} from '@/server/lib/notifications/push-crypto.server';

export interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
  createdAt: number;
  lastSuccessAt: number | null;
  failureCount: number;
}

export interface ExternalChannel {
  id: string;
  kind: 'ntfy';
  url: string;
  topic: string;
  enabled: boolean;
  createdAt: number;
}

function maskEndpoint(endpoint: string): string {
  try {
    const url = new URL(endpoint);
    return `${url.origin}/…`;
  } catch {
    return '(invalid endpoint)';
  }
}

interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string;
  created_at: number;
  last_success_at: number | null;
  failure_count: number;
}

function toSubscription(row: SubRow): PushSubscriptionRecord {
  return {
    id: row.id,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
    userAgent: row.user_agent,
    createdAt: row.created_at,
    lastSuccessAt: row.last_success_at,
    failureCount: row.failure_count,
  };
}

export async function savePushSubscription(input: { endpoint?: unknown; keys?: unknown; userAgent?: unknown }): Promise<{ ok: true; subscription: PushSubscriptionRecord } | { ok: false; error: string }> {
  const endpoint = typeof input.endpoint === 'string' ? input.endpoint.trim() : '';
  if (!endpoint || !/^https?:\/\//.test(endpoint)) return { ok: false, error: 'A valid push endpoint is required' };
  const keys = input.keys && typeof input.keys === 'object' ? input.keys as Record<string, unknown> : {};
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh : '';
  const auth = typeof keys.auth === 'string' ? keys.auth : '';
  if (!p256dh || !auth) return { ok: false, error: 'keys.p256dh and keys.auth are required' };
  const db = await getDb();
  const id = randomUUID();
  const now = Date.now();
  const userAgent = typeof input.userAgent === 'string' ? input.userAgent.slice(0, 300) : '';
  await db.run(
    `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, failure_count = 0`,
    [id, endpoint, p256dh, auth, userAgent, now],
  );
  const row = (await db.get<SubRow>('SELECT id, endpoint, p256dh, auth, user_agent, created_at, last_success_at, failure_count FROM push_subscriptions WHERE endpoint = ?', [endpoint])) as SubRow;
  return { ok: true, subscription: toSubscription(row) };
}

export async function listPushSubscriptions(): Promise<Array<Omit<PushSubscriptionRecord, 'endpoint' | 'p256dh' | 'auth'> & { endpoint: string }>> {
  const db = await getDb();
  const rows = (await db.all(
    'SELECT id, endpoint, p256dh, auth, user_agent, created_at, last_success_at, failure_count FROM push_subscriptions ORDER BY created_at DESC',
  )) as SubRow[];
  return rows.map((row) => {
    const record = toSubscription(row);
    return {
      id: record.id,
      endpoint: maskEndpoint(record.endpoint),
      userAgent: record.userAgent,
      createdAt: record.createdAt,
      lastSuccessAt: record.lastSuccessAt,
      failureCount: record.failureCount,
    };
  });
}

export async function deletePushSubscription(endpoint: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('DELETE FROM push_subscriptions WHERE endpoint = ?', [endpoint]);
  return (result.changes ?? 0) > 0;
}

/** Send one web-push notification; returns the HTTP status or an error. */
export async function sendWebPush(
  subscription: PushSubscriptionRecord,
  payload: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status?: number; error?: string }> {
  try {
    const keys = loadOrCreateVapidKeys();
    const body = encryptWebPushPayload(Buffer.from(JSON.stringify(payload)), subscription.p256dh, subscription.auth);
    const response = await fetchImpl(subscription.endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: vapidAuthorization(subscription.endpoint, keys),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '3600',
        Urgency: 'high',
      },
      body: body as unknown as BodyInit,
    });
    return response.ok ? { ok: true, status: response.status } : { ok: false, status: response.status, error: `Push service answered HTTP ${response.status}` };
  } catch (caught) {
    return { ok: false, error: caught instanceof Error ? caught.message : String(caught) };
  }
}

export async function deliverNotificationToPush(event: NotificationEvent, fetchImpl: typeof fetch = fetch): Promise<{ attempted: number; delivered: number; failed: number }> {
  const db = await getDb();
  const rows = (await db.all('SELECT id, endpoint, p256dh, auth, user_agent, created_at, last_success_at, failure_count FROM push_subscriptions')) as SubRow[];
  let attempted = 0;
  let delivered = 0;
  let failed = 0;
  const payload = {
    title: event.title,
    body: event.body,
    kind: event.kind,
    sessionId: event.sessionId,
    tag: `${event.kind}:${event.sessionId}`,
    url: `/?sessionId=${encodeURIComponent(event.sessionId)}`,
  };
  for (const row of rows) {
    attempted += 1;
    const result = await sendWebPush(toSubscription(row), payload, fetchImpl);
    const now = Date.now();
    if (result.ok) delivered += 1;
    else failed += 1;
    await db.run(
      'INSERT INTO push_deliveries (subscription_id, channel, status, response_code, error, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [row.id, 'webpush', result.ok ? 'delivered' : 'failed', result.status ?? null, result.error ?? null, now],
    );
    if (result.ok) {
      await db.run('UPDATE push_subscriptions SET last_success_at = ?, failure_count = 0 WHERE id = ?', [now, row.id]);
    } else {
      await db.run('UPDATE push_subscriptions SET failure_count = failure_count + 1 WHERE id = ?', [row.id]);
    }
  }
  return { attempted, delivered, failed };
}

export async function listExternalChannels(): Promise<ExternalChannel[]> {
  const db = await getDb();
  const rows = (await db.all('SELECT id, kind, url, topic, enabled, created_at FROM notification_channels ORDER BY created_at DESC')) as Array<{
    id: string; kind: string; url: string; topic: string; enabled: number; created_at: number;
  }>;
  return rows.map((row) => ({ id: row.id, kind: 'ntfy', url: row.url, topic: row.topic, enabled: row.enabled !== 0, createdAt: row.created_at }));
}

export async function createNtfyChannel(input: { url?: unknown; topic?: unknown; token?: unknown }): Promise<{ ok: true; channel: ExternalChannel } | { ok: false; error: string }> {
  const url = typeof input.url === 'string' ? input.url.trim().replace(/\/$/, '') : '';
  const topic = typeof input.topic === 'string' ? input.topic.trim() : '';
  if (!url || !/^https?:\/\//.test(url)) return { ok: false, error: 'url must be an http(s) URL' };
  if (!topic) return { ok: false, error: 'topic is required' };
  const db = await getDb();
  const id = randomUUID();
  const now = Date.now();
  await db.run(
    'INSERT INTO notification_channels (id, kind, url, topic, token, enabled, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [id, 'ntfy', url, topic, typeof input.token === 'string' ? input.token : '', now],
  );
  return { ok: true, channel: { id, kind: 'ntfy', url, topic, enabled: true, createdAt: now } };
}

export async function deleteExternalChannel(id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('DELETE FROM notification_channels WHERE id = ?', [id]);
  return (result.changes ?? 0) > 0;
}

/** Deliver one event to every enabled ntfy channel with the tap link. */
export async function deliverNotificationToNtfy(event: NotificationEvent, fetchImpl: typeof fetch = fetch): Promise<{ attempted: number; delivered: number; failed: number }> {
  const db = await getDb();
  const rows = (await db.all('SELECT id, url, topic, token FROM notification_channels WHERE enabled = 1')) as Array<{ id: string; url: string; topic: string; token: string }>;
  let attempted = 0;
  let delivered = 0;
  let failed = 0;
  for (const row of rows) {
    attempted += 1;
    const target = `${row.url}/${encodeURIComponent(row.topic)}`;
    try {
      const response = await fetchImpl(target, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Title: event.title.slice(0, 120),
          Priority: event.kind === 'error' ? 'high' : 'default',
          Tags: event.kind,
          ...(row.token ? { Authorization: `Bearer ${row.token}` } : {}),
        },
        body: `${event.body}\n\n/?sessionId=${encodeURIComponent(event.sessionId)}`,
      });
      if (response.ok) delivered += 1;
      else failed += 1;
      await db.run(
        'INSERT INTO push_deliveries (subscription_id, channel, status, response_code, error, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [row.id, 'ntfy', response.ok ? 'delivered' : 'failed', response.status, response.ok ? null : `ntfy answered HTTP ${response.status}`, Date.now()],
      );
    } catch (caught) {
      failed += 1;
      await db.run(
        'INSERT INTO push_deliveries (subscription_id, channel, status, response_code, error, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        [row.id, 'ntfy', 'failed', null, caught instanceof Error ? caught.message : String(caught), Date.now()],
      );
    }
  }
  return { attempted, delivered, failed };
}

let started = false;
let unsubscribeListener: (() => void) | null = null;

/** Start the push/ntfy channel dispatcher once per process. */
export function startPushDispatcher(): void {
  if (started) return;
  started = true;
  unsubscribeListener = onNotificationEvent((event) => {
    void deliverNotificationToPush(event).catch(() => {});
    void deliverNotificationToNtfy(event).catch(() => {});
  });
}

export function stopPushDispatcher(): void {
  unsubscribeListener?.();
  unsubscribeListener = null;
  started = false;
}

export async function ensureVapidFileMode(): Promise<void> {
  const file = vapidPath();
  if (!existsSync(file)) loadOrCreateVapidKeys();
  try {
    await chmod(file, 0o600);
  } catch {
    // Best-effort on filesystems without POSIX modes.
  }
}
