/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Outbound webhooks with an outbox, HMAC signing, bounded retries and SSRF
 * guards. Delivery runs on a timer, never inside a run's settle path.
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { getDb } from '@/server/db.server';
import { onNotificationEvent } from '@/server/lib/notifications/feed.server';
import type { NotificationEvent } from '@/shared/lib/notifications/events';

export const WEBHOOK_EVENTS = ['run.finish', 'run.error', 'ask', 'schedule.complete', 'budget.threshold', 'notification'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export interface WebhookSubscription {
  id: string;
  url: string;
  events: WebhookEvent[];
  workspaceScope: string;
  enabled: boolean;
  createdAt: number;
}

interface SubscriptionRow {
  id: string;
  url: string;
  secret: string;
  events: string;
  workspace_scope: string;
  enabled: number;
  created_at: number;
}

function toSubscription(row: SubscriptionRow): WebhookSubscription {
  let events: WebhookEvent[] = [];
  try {
    const parsed = JSON.parse(row.events);
    if (Array.isArray(parsed)) events = parsed.filter((event): event is WebhookEvent => WEBHOOK_EVENTS.includes(event));
  } catch {
    events = [];
  }
  return {
    id: row.id,
    url: row.url,
    events,
    workspaceScope: row.workspace_scope,
    enabled: row.enabled !== 0,
    createdAt: row.created_at,
  };
}

/**
 * Refuse URLs that target loopback, link-local, private ranges or metadata.
 * The operator configures these URLs, but a compromised receiver redirecting
 * to metadata must not be followed; redirects are refused outright.
 */
export function validateWebhookUrl(raw: string): { ok: true; url: URL } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'url must be a valid http(s) URL' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'url must use http or https' };
  }
  const host = url.hostname.toLowerCase();
  if (
    host === 'localhost' || host === '::1' || host === '[::1]' || host === '0.0.0.0' ||
    host.endsWith('.local') || host.endsWith('.internal') ||
    /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return { ok: false, error: 'url may not target loopback, private, link-local or internal hosts' };
  }
  return { ok: true, url };
}

export async function createWebhook(
  accountId: string,
  input: { url?: unknown; events?: unknown; workspaceScope?: unknown },
): Promise<{ ok: true; subscription: WebhookSubscription; secret: string } | { ok: false; error: string }> {
  if (typeof input.url !== 'string') return { ok: false, error: 'url is required' };
  const valid = validateWebhookUrl(input.url);
  if (!valid.ok) return { ok: false, error: valid.error };
  const events = Array.isArray(input.events)
    ? input.events.filter((event): event is WebhookEvent => WEBHOOK_EVENTS.includes(event as WebhookEvent))
    : [];
  if (events.length === 0) return { ok: false, error: `At least one event is required: ${WEBHOOK_EVENTS.join(', ')}` };
  const id = randomUUID();
  const secret = `whsec_${randomBytes(24).toString('hex')}`;
  const workspaceScope = typeof input.workspaceScope === 'string' ? input.workspaceScope.trim() : '';
  const now = Date.now();
  const db = await getDb();
  await db.run(
    'INSERT INTO webhook_subscriptions (id, account_id, url, secret, events, workspace_scope, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
    [id, accountId, valid.url.toString(), secret, JSON.stringify(events), workspaceScope, now],
  );
  return { ok: true, secret, subscription: { id, url: valid.url.toString(), events, workspaceScope, enabled: true, createdAt: now } };
}

export async function listWebhooks(accountId: string): Promise<WebhookSubscription[]> {
  const db = await getDb();
  const rows = (await db.all(
    'SELECT id, url, secret, events, workspace_scope, enabled, created_at FROM webhook_subscriptions WHERE account_id = ? ORDER BY created_at DESC',
    [accountId],
  )) as SubscriptionRow[];
  return rows.map(toSubscription);
}

export async function deleteWebhook(accountId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const result = await db.run('DELETE FROM webhook_subscriptions WHERE id = ? AND account_id = ?', [id, accountId]);
  return (result.changes ?? 0) > 0;
}

/** Queue one delivery for every subscription that matches the event. */
export async function enqueueWebhookEvent(event: WebhookEvent, payload: Record<string, unknown>): Promise<number> {
  const db = await getDb();
  const rows = (await db.all('SELECT id, events FROM webhook_subscriptions WHERE enabled = 1')) as Array<{ id: string; events: string }>;
  const now = Date.now();
  let queued = 0;
  for (const row of rows) {
    const events = toSubscription({ ...row, url: '', secret: '', workspace_scope: '', enabled: 1, created_at: 0 } as SubscriptionRow).events;
    if (!events.includes(event)) continue;
    await db.run(
      'INSERT INTO webhook_deliveries (subscription_id, event, payload, status, attempts, next_attempt_at, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?)',
      [row.id, event, JSON.stringify(payload), 'pending', now, now, now],
    );
    queued += 1;
  }
  if (queued > 0) wakeDelivery();
  return queued;
}

export function signWebhookPayload(secret: string, timestamp: number, rawBody: string): string {
  const signature = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return `sha256=${signature}`;
}

interface DeliveryRow {
  id: number;
  subscription_id: string;
  event: string;
  payload: string;
  attempts: number;
  next_attempt_at: number;
}

const MAX_ATTEMPTS = 3;

/** Deliver due rows once. Returns counts for tests and the worker log. */
export async function deliverPendingWebhooks(fetchImpl: typeof fetch = fetch): Promise<{ attempted: number; delivered: number; failed: number }> {
  const db = await getDb();
  const rows = (await db.all(
    "SELECT id, subscription_id, event, payload, attempts, next_attempt_at FROM webhook_deliveries WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY id ASC LIMIT 20",
    [Date.now()],
  )) as DeliveryRow[];
  let attempted = 0;
  let delivered = 0;
  let failed = 0;
  for (const row of rows) {
    const sub = await db.get<SubscriptionRow & { enabled: number }>(
      'SELECT id, url, secret, events, workspace_scope, enabled, created_at FROM webhook_subscriptions WHERE id = ?',
      [row.subscription_id],
    );
    if (!sub || sub.enabled === 0) {
      await db.run("UPDATE webhook_deliveries SET status = 'cancelled', updated_at = ? WHERE id = ?", [Date.now(), row.id]);
      continue;
    }
    const valid = validateWebhookUrl(sub.url);
    let ok = false;
    let responseCode: number | null = null;
    let errorText: string | null = null;
    if (!valid.ok) {
      errorText = valid.error;
    } else {
      attempted += 1;
      const timestamp = Math.floor(Date.now() / 1000);
      try {
        const response = await fetchImpl(sub.url, {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(10_000),
          headers: {
            'content-type': 'application/json',
            'user-agent': 'Kabmo-Webhooks/1',
            'x-kabmo-event': row.event,
            'x-kabmo-timestamp': String(timestamp),
            'x-kabmo-signature': signWebhookPayload(sub.secret, timestamp, row.payload),
          },
          body: row.payload,
        });
        responseCode = response.status;
        ok = response.status >= 200 && response.status < 300;
        if (!ok) errorText = `Receiver answered HTTP ${response.status}`;
      } catch (caught) {
        errorText = caught instanceof Error ? caught.message : String(caught);
      }
    }
    const attempts = row.attempts + 1;
    const now = Date.now();
    if (ok) delivered += 1;
    else failed += 1;
    const status = ok ? 'delivered' : attempts >= MAX_ATTEMPTS ? 'failed' : 'pending';
    const backoff = Math.min(60_000, 1000 * 2 ** attempts);
    await db.run(
      'UPDATE webhook_deliveries SET status = ?, attempts = ?, next_attempt_at = ?, response_code = ?, error = ?, updated_at = ? WHERE id = ?',
      [status, attempts, now + backoff, responseCode, errorText, now, row.id],
    );
  }
  return { attempted, delivered, failed };
}

let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/** When the next pending delivery is due, or null when the outbox is empty. */
export async function nextPendingWebhookAt(): Promise<number | null> {
  const db = await getDb();
  const row = await db.get<{ at: number | null }>(
    "SELECT MIN(next_attempt_at) AS at FROM webhook_deliveries WHERE status = 'pending'",
  );
  return typeof row?.at === 'number' && Number.isFinite(row.at) ? row.at : null;
}

function scheduleDelivery(delayMs: number): void {
  if (!started || timer !== null) return;
  timer = setTimeout(() => {
    timer = null;
    void pass();
  }, Math.max(0, delayMs));
  timer.unref?.();
}

async function pass(): Promise<void> {
  try {
    await deliverPendingWebhooks();
  } catch (error) {
    console.error('[webhooks] delivery pass failed:', error);
  }
  if (!started) return;
  try {
    const next = await nextPendingWebhookAt();
    if (next !== null) scheduleDelivery(next - Date.now());
  } catch (error) {
    console.error('[webhooks] could not read pending deliveries:', error);
  }
}

function wakeDelivery(): void {
  if (!started) return;
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  scheduleDelivery(0);
}

/** Register the notification -> outbox listener and the delivery timer once per process. */
export function startWebhookDispatcher(): void {
  if (started) return;
  started = true;
  onNotificationEvent((event: NotificationEvent) => {
    const mapped: WebhookEvent = event.kind === 'ask' ? 'ask' : event.kind === 'error' ? 'run.error' : 'run.finish';
    void enqueueWebhookEvent(mapped, {
      event: mapped,
      sessionId: event.sessionId,
      title: event.title,
      body: event.body,
      at: event.at,
      durationMs: event.durationMs ?? null,
    }).catch(() => {});
  });
  // One boot check: an outbox with nothing pending leaves no timer at all.
  void nextPendingWebhookAt()
    .then((next) => {
      if (next !== null) scheduleDelivery(next - Date.now());
    })
    .catch(() => {});
}

export function stopWebhookDispatcher(): void {
  started = false;
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

export async function listWebhookDeliveries(accountId: string): Promise<Array<{ id: number; subscriptionId: string; event: string; status: string; attempts: number; responseCode: number | null; error: string | null; createdAt: number }>> {
  const db = await getDb();
  const rows = (await db.all(
    `SELECT d.id, d.subscription_id, d.event, d.status, d.attempts, d.response_code, d.error, d.created_at
       FROM webhook_deliveries d JOIN webhook_subscriptions s ON s.id = d.subscription_id
      WHERE s.account_id = ? ORDER BY d.id DESC LIMIT 50`,
    [accountId],
  )) as Array<{ id: number; subscription_id: string; event: string; status: string; attempts: number; response_code: number | null; error: string | null; created_at: number }>;
  return rows.map((row) => ({
    id: row.id,
    subscriptionId: row.subscription_id,
    event: row.event,
    status: row.status,
    attempts: row.attempts,
    responseCode: row.response_code,
    error: row.error,
    createdAt: row.created_at,
  }));
}
