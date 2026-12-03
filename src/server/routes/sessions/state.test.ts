/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The two keyspaces of the client-owned UI state: a real chat stores in
 * `session_ui_state`, a folder workspace session stores in
 * `workspace_ui_state`. One route, one shape, and never the other table.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { getDb } from '@/server/db.server';
import type { DbClient } from '@kabmo-labs/kabmo-db/client';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { getSessionState, putSessionState } from '@/server/routes/sessions/state';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';

let db: DbClient;

beforeEach(async () => {
  await isolateDb();
  db = await getDb();
});

afterEach(async () => {
  await releaseDb();
});

function jsonRequest(method: string, body: unknown): Request {
  return new Request('http://localhost/api/x', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('per-session UI state', () => {
  const put = async (body: unknown): Promise<Response> =>
    putSessionState({ request: jsonRequest('POST', body), params: { sessionId: 'state-test' } } as unknown as ActionFunctionArgs) as unknown as Response;

  test('a missing id is a 400', async () => {
    const res = (await putSessionState({ request: jsonRequest('POST', { state: {} }),
      params: {},
    } as unknown as ActionFunctionArgs) as unknown as Response);
    expect(res.status).toBe(400);
  });

  test('a wrong verb is a 405', async () => {
    const res = (await putSessionState({ request: jsonRequest('PUT', { state: {} }),
      params: { sessionId: 'state-test' },
    } as unknown as ActionFunctionArgs) as unknown as Response);
    expect(res.status).toBe(405);
  });

  test('only an object state is accepted', async () => {
    for (const body of [{}, { state: null }, { state: [] }, { state: 'x' }, []]) {
      expect((await put(body)).status).toBe(400);
    }
  });

  test('a valid state round-trips through the store', async () => {
    const res: Response = await put({ state: { sidebar: 'open', n: 3 } });
    expect(res.status).toBe(200);
    const read = (await getSessionState({ params: { sessionId: 'state-test' } } as unknown as ActionFunctionArgs) as unknown as Response);
    expect(await read.json()).toMatchObject({ sessionId: 'state-test', state: { sidebar: 'open', n: 3 } });
  });

  test('a missing id on the read is a 400', async () => {
    expect((await getSessionState({ params: {} } as unknown as ActionFunctionArgs)).status).toBe(400);
  });

  test('a workspace id round-trips through its own table', async () => {
    const workspaceId = 'workspace-4242';
    const write = (await putSessionState({
      request: jsonRequest('POST', { state: { layout: { activeRightPanel: 'git' } } }),
      params: { sessionId: workspaceId },
    } as unknown as ActionFunctionArgs)) as Response;
    expect(write.status).toBe(200);

    const read = (await getSessionState({ params: { sessionId: workspaceId } } as unknown as ActionFunctionArgs)) as Response;
    expect(await read.json()).toMatchObject({
      sessionId: workspaceId,
      state: { layout: { activeRightPanel: 'git' } },
    });
    expect(await db.get('SELECT state FROM workspace_ui_state WHERE workspace_id = ?', [workspaceId])).toBeTruthy();
    expect(await db.get('SELECT state FROM session_ui_state WHERE session_id = ?', [workspaceId])).toBeNull();
  });
});
