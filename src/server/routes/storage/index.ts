/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import { authenticatedAccount, isAuthEnabled } from '@/server/lib/auth/guard';
import {
  RETENTION_STORES,
  applyRetention,
  buildStorageReport,
  compactDatabase,
  planRetention,
  type RetentionStore,
} from '@/server/lib/storage/storage.server';

async function storageAction(request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'Expected a JSON object body' }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const action = input.action;
  if (action === 'scan') return json(await buildStorageReport());
  if (action === 'compact') {
    const result = await compactDatabase();
    if (!result.ok) return json({ error: result.error }, { status: 409 });
    return json({ result, report: await buildStorageReport() });
  }
  if (action !== 'prune-preview' && action !== 'prune-apply') {
    return json({ error: 'action must be scan, prune-preview, prune-apply or compact' }, { status: 400 });
  }
  const store = input.store;
  if (!RETENTION_STORES.includes(store as RetentionStore)) {
    return json({ error: `store must be one of ${RETENTION_STORES.join(', ')}` }, { status: 400 });
  }
  const olderThanDays = typeof input.olderThanDays === 'number' && Number.isFinite(input.olderThanDays)
    ? input.olderThanDays
    : undefined;
  if (olderThanDays !== undefined && olderThanDays < 0) {
    return json({ error: 'olderThanDays cannot be negative' }, { status: 400 });
  }
  if (action === 'prune-preview') {
    return json({ plan: planRetention(store as RetentionStore, { olderThanDays }) });
  }
  const result = await applyRetention(store as RetentionStore, { olderThanDays });
  return json({ result, report: await buildStorageReport() });
}

const getReport: HandlerBinding = {
  method: 'GET',
  path: '/api/storage',
  handler: async () => {
    const report = await buildStorageReport();
    return json(report, { headers: { 'Cache-Control': 'no-store' } });
  },
};

const act: HandlerBinding = {
  method: 'POST',
  path: '/api/storage',
  handler: async ({ request }) => {
    if (isAuthEnabled() && !authenticatedAccount(request)) {
      return json({ error: 'Sign in to manage storage.' }, { status: 401 });
    }
    return storageAction(request);
  },
};

export const storageBindings: HandlerBinding[] = [getReport, act];
