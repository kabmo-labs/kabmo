/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { ensureAutomationSchema } from '@/server/lib/automation/schema.server';
import {
  authorizeApiToken,
  createApiToken,
  listApiTokens,
  requiredScopeForRoute,
  revokeApiToken,
  verifyApiToken,
} from '@/server/lib/automation/tokens.server';
import {
  createWebhook,
  deliverPendingWebhooks,
  enqueueWebhookEvent,
  listWebhookDeliveries,
  nextPendingWebhookAt,
  signWebhookPayload,
  validateWebhookUrl,
} from '@/server/lib/automation/webhooks.server';

beforeEach(async () => {
  await isolateDb();
  await ensureAutomationSchema(await getDb());
});

afterEach(async () => {
  await releaseDb();
});

describe('API tokens', () => {
  test('creates a hashed token, verifies it, enforces scopes and revokes it', async () => {
    const created = await createApiToken('root', {
      name: 'CI',
      scopes: ['sessions:read'],
      workspaceScope: '/work/a',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.token.startsWith('kabmo_api_')).toBe(true);
    const listed = await listApiTokens('root');
    expect(JSON.stringify(listed)).not.toContain(created.value.token);

    const verified = await verifyApiToken(created.value.token);
    expect(verified?.name).toBe('CI');
    const request = (url: string, method = 'GET') => new Request(url, { method });
    expect(authorizeApiToken(verified!, request('http://localhost/api/sessions/list?root=/work/a'), '/api/sessions/list')).toBeUndefined();
    expect(authorizeApiToken(verified!, request('http://localhost/api/settings/usage'), '/api/settings/usage')?.status).toBe(403);
    expect(authorizeApiToken(verified!, request('http://localhost/api/sessions/list?root=/work/b'), '/api/sessions/list')?.status).toBe(403);

    expect(requiredScopeForRoute('GET', '/api/sessions/abc/changes')).toBe('changes:read');
    expect(requiredScopeForRoute('POST', '/api/schedule')).toBe('schedules:write');
    expect(requiredScopeForRoute('GET', '/api/nope')).toBeNull();

    expect(await revokeApiToken('root', created.value.record.id)).toBe(true);
    expect(await verifyApiToken(created.value.token)).toBeNull();
  });

  test('rejects invalid token payloads', async () => {
    expect(await createApiToken('root', { name: '', scopes: ['sessions:read'] })).toMatchObject({ ok: false });
    expect(await createApiToken('root', { name: 'x', scopes: [] })).toMatchObject({ ok: false });
    expect(await createApiToken('root', { name: 'x', scopes: ['sessions:read'], expiresAt: 1 })).toMatchObject({ ok: false });
  });
});

describe('webhooks', () => {
  test('validates URLs and refuses private targets', () => {
    expect(validateWebhookUrl('http://localhost:3000/x')).toMatchObject({ ok: false });
    expect(validateWebhookUrl('http://127.0.0.1/x')).toMatchObject({ ok: false });
    expect(validateWebhookUrl('http://169.254.169.254/latest')).toMatchObject({ ok: false });
    expect(validateWebhookUrl('http://10.0.0.5/x')).toMatchObject({ ok: false });
    expect(validateWebhookUrl('ftp://example.com/x')).toMatchObject({ ok: false });
    expect(validateWebhookUrl('https://example.com/hook')).toMatchObject({ ok: true });
  });

  test('queues, signs, delivers and records attempts', async () => {
    const created = await createWebhook('root', { url: 'https://example.com/hook', events: ['run.finish'] });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    await enqueueWebhookEvent('run.finish', { event: 'run.finish', sessionId: 's1' });
    await enqueueWebhookEvent('run.error', { event: 'run.error', sessionId: 's1' });

    const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const headers = Object.fromEntries(new Headers(init?.headers).entries());
      calls.push({ url: String(url), headers, body: String(init?.body ?? '') });
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    const result = await deliverPendingWebhooks(fakeFetch);
    expect(result).toEqual({ attempted: 1, delivered: 1, failed: 0 });
    expect(calls).toHaveLength(1);
    const timestamp = Number(calls[0].headers['x-kabmo-timestamp']);
    expect(calls[0].headers['x-kabmo-signature']).toBe(
      signWebhookPayload(created.secret, timestamp, calls[0].body),
    );
    const deliveries = await listWebhookDeliveries('root');
    expect(deliveries[0]).toMatchObject({ event: 'run.finish', status: 'delivered', attempts: 1, responseCode: 204 });
  });

  test('reports the next pending delivery time, or null when the outbox is empty', async () => {
    expect(await nextPendingWebhookAt()).toBeNull();
    const created = await createWebhook('root', { url: 'https://example.com/hook', events: ['run.finish'] });
    if (!created.ok) throw new Error('create failed');
    await enqueueWebhookEvent('run.finish', { event: 'run.finish', sessionId: 's1' });
    expect(await nextPendingWebhookAt()).toEqual(expect.any(Number));
  });

  test('retries a failed delivery up to the cap', async () => {
    const created = await createWebhook('root', { url: 'https://example.com/hook', events: ['run.finish'] });
    if (!created.ok) throw new Error('create failed');
    await enqueueWebhookEvent('run.finish', { event: 'run.finish', sessionId: 's1' });
    const failing = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
    await deliverPendingWebhooks(failing);
    let deliveries = await listWebhookDeliveries('root');
    expect(deliveries[0]).toMatchObject({ status: 'pending', attempts: 1 });
    await (await getDb()).run('UPDATE webhook_deliveries SET next_attempt_at = 0');
    await deliverPendingWebhooks(failing);
    await (await getDb()).run('UPDATE webhook_deliveries SET next_attempt_at = 0');
    await deliverPendingWebhooks(failing);
    deliveries = await listWebhookDeliveries('root');
    expect(deliveries[0]).toMatchObject({ status: 'failed', attempts: 3 });
    expect(deliveries[0].error).toContain('offline');
  });
});
