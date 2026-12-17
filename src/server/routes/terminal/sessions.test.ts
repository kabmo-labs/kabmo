/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { action } from '@/server/routes/terminal/sessions';

beforeEach(async () => {
  await isolateDb();
});

afterEach(async () => {
  await releaseDb();
});

describe('terminal inventory action', () => {
  test('rejects wrong methods and missing ids, accepts DELETE', async () => {
    const wrong = await action({
      request: new Request('http://localhost/api/terminal/sessions', { method: 'POST' }),
      params: {},
    }) as Response;
    expect(wrong.status).toBe(405);
    const missing = await action({
      request: new Request('http://localhost/api/terminal/sessions', { method: 'DELETE' }),
      params: {},
    }) as Response;
    expect(missing.status).toBe(400);
    const ok = await action({
      request: new Request('http://localhost/api/terminal/sessions?id=dead-shell', { method: 'DELETE' }),
      params: {},
    }) as Response;
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, id: 'dead-shell' });
  });
});
