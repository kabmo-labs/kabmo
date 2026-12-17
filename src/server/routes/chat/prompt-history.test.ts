/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET /api/chat/prompt-history — the scope the composer's ArrowUp asks for.
 *
 * The static path shares its position with `:sessionId`, which is why the
 * route is mounted before the session loader in `chat/index.ts`. This file
 * pins both the scope rules and that ordering: a bare request must answer the
 * merged list, never `{ error: 'Session ID is required' }`.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { listPromptRecords, listPrompts, recordPrompt } from '@/server/lib/chat/prompt-history.server';
import { action, loader } from '@/server/routes/chat/prompt-history';
import { chatBindings } from '@/server/routes/chat';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';

beforeEach(async () => {
  await isolateDb();
});

afterEach(async () => {
  await releaseDb();
});

function request(path: string): Request {
  return new Request(`http://localhost${path}`);
}

describe('chat prompt-history loader', () => {
  test('answers the merged list when no session is named', async () => {
    await recordPrompt('s1', 'from one');
    await recordPrompt('s2', 'from two');
    const response = (await loader({ request: request('/api/chat/prompt-history') } as never)) as Response;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ prompts: ['from two', 'from one'] });
  });

  test('scopes to the named session', async () => {
    await recordPrompt('s1', 'from one');
    await recordPrompt('s2', 'from two');
    const response = (await loader({ request: request('/api/chat/prompt-history?sessionId=s1') } as never)) as Response;
    expect(await response.json()).toEqual({ prompts: ['from one'] });
  });

  test('clamps an out-of-range limit instead of failing', async () => {
    await recordPrompt('s1', 'one');
    await recordPrompt('s1', 'two');
    const clamped = (await loader({ request: request('/api/chat/prompt-history?limit=0') } as never)) as Response;
    expect(await clamped.json()).toEqual({ prompts: ['two'] });
    const junk = (await loader({ request: request('/api/chat/prompt-history?limit=abc') } as never)) as Response;
    expect((await junk.json()).prompts).toHaveLength(2);
  });

  test('is mounted ahead of the session route it shares a position with', () => {
    const paths = chatBindings.map((binding) => binding.path);
    expect(paths.indexOf('/api/chat/prompt-history')).toBeLessThan(paths.indexOf('/api/chat/:sessionId'));
  });

  test('the store it reads is the one a sent prompt writes', async () => {
    await recordPrompt('s9', 'sent once');
    expect(await listPrompts('s9')).toEqual(['sent once']);
  });

  test('records=1 answers the richer history rows without changing the default shape', async () => {
    await recordPrompt('s1', 'show records');
    const response = (await loader({ request: request('/api/chat/prompt-history?records=1') } as never)) as Response;
    const body = (await response.json()) as { records: Array<{ id: number; text: string; sessionId: string }> };
    expect(body.records).toHaveLength(1);
    expect(body.records[0]).toMatchObject({ text: 'show records', sessionId: 's1', workspaceName: null });
  });

  test('DELETE removes one row, rejects bad ids, and clears all', async () => {
    await recordPrompt('s1', 'delete me');
    const [record] = await listPromptRecords('s1');
    const removed = (await action({
      request: new Request(`http://localhost/api/chat/prompt-history?id=${record!.id}`, { method: 'DELETE' }),
      params: {},
    } as never)) as Response;
    expect(removed.status).toBe(200);
    expect(await listPrompts('s1')).toEqual([]);
    const missing = (await action({
      request: new Request(`http://localhost/api/chat/prompt-history?id=${record!.id}`, { method: 'DELETE' }),
      params: {},
    } as never)) as Response;
    expect(missing.status).toBe(404);
    const bad = (await action({
      request: new Request('http://localhost/api/chat/prompt-history', { method: 'DELETE' }),
      params: {},
    } as never)) as Response;
    expect(bad.status).toBe(400);
    await recordPrompt('s1', 'one');
    await recordPrompt('s2', 'two');
    const cleared = (await action({
      request: new Request('http://localhost/api/chat/prompt-history?all=1', { method: 'DELETE' }),
      params: {},
    } as never)) as Response;
    expect(await cleared.json()).toEqual({ ok: true, removed: 2 });
    const wrongMethod = (await action({
      request: new Request('http://localhost/api/chat/prompt-history', { method: 'POST' }),
      params: {},
    } as never)) as Response;
    expect(wrongMethod.status).toBe(405);
  });
});
