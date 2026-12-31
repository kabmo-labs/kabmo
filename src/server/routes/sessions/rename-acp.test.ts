/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Renaming a chat that runs on an ACP harness.
 *
 * An ACP agent keeps its title in its own store, and a non-omp chat has no
 * JSONL for the title-slot path to write: the route used to answer 404 for a
 * row the sidebar had drawn. omp 19.9.1 advertises `session/set_title`
 * (`sessionCapabilities.title`), so a live chat forwards the rename to its
 * agent and a recorded chat with no file keeps the title in `harness_sessions`
 * — the row the sidebar draws. A refusal from the agent is its own sentence,
 * not a swallowed 404.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { getDb } from '@/server/db.server';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { claimHarness } from '@kabmo-labs/kabmo-harness/registry';
import { saveHarnessSession } from '@kabmo-labs/kabmo-harness/session/session-store.server';
import { renameSession } from '@/server/routes/sessions/session';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';

const saved = {
  agentDir: Bun.env.PI_CODING_AGENT_DIR,
  mock: Bun.env.MOCK,
  sessions: globalThis.__ompSessions,
};

let root = '';

beforeAll(async () => {
  root = await fs.promises.mkdtemp(join(tmpdir(), 'omc-rename-acp-'));
  Bun.env.PI_CODING_AGENT_DIR = join(root, 'agent');
  Bun.env.MOCK = 'false';
});

afterAll(async () => {
  if (saved.agentDir === undefined) delete Bun.env.PI_CODING_AGENT_DIR;
  else Bun.env.PI_CODING_AGENT_DIR = saved.agentDir;
  if (saved.mock === undefined) delete Bun.env.MOCK;
  else Bun.env.MOCK = saved.mock;
  if (saved.sessions === undefined) delete globalThis.__ompSessions;
  else globalThis.__ompSessions = saved.sessions;
  await releaseDb();
  removeDir(root);
});

beforeEach(async () => {
  await isolateDb();
});

function formPost(body: Record<string, string>): Request {
  const form = new FormData();
  for (const [key, value] of Object.entries(body)) form.append(key, value);
  return new Request('http://localhost/api/x', { method: 'POST', body: form });
}

async function rename(sessionId: string, name: string): Promise<Response> {
  return (await renameSession({
    request: formPost({ name }),
    params: { sessionId },
  } as unknown as ActionFunctionArgs)) as unknown as Response;
}

async function storedTitle(sessionId: string): Promise<string | undefined> {
  const db = await getDb();
  const row = (await db.get('SELECT title FROM harness_sessions WHERE session_id = ?', [sessionId])) as
    | { title?: string }
    | null;
  return row?.title ?? undefined;
}

async function withLive(
  id: string,
  wrapper: Record<string, unknown>,
  run: () => Promise<void>,
): Promise<void> {
  globalThis.__ompSessions ??= new Map();
  globalThis.__ompSessions.set(id, wrapper as never);
  claimHarness(wrapper as never, 'claude');
  try {
    await run();
  } finally {
    globalThis.__ompSessions.delete(id);
  }
}

describe('renaming an ACP chat', () => {
  test('a live chat that advertises title renames through its agent', async () => {
    const id = 'acp-rename-live';
    const commands: Record<string, unknown>[] = [];
    await saveHarnessSession({ sessionId: id, harness: 'claude', agentSessionId: id, cwd: '/tmp' });
    await withLive(
      id,
      {
        sessionId: id,
        harness: 'claude',
        isAlive: () => true,
        capabilities: { titleSession: true },
        send: async (command: Record<string, unknown>) => {
          commands.push(command);
          return { name: command.name };
        },
      },
      async () => {
        const res = await rename(id, 'Renamed live');
        expect(res.status).toBe(200);
        expect(commands).toEqual([{ type: 'set_session_name', name: 'Renamed live' }]);
        expect(await storedTitle(id)).toBe('Renamed live');
      },
    );
  });

  test("a live chat's refusal is its own sentence, not a 404", async () => {
    const id = 'acp-rename-refused';
    await saveHarnessSession({ sessionId: id, harness: 'claude', agentSessionId: id, cwd: '/tmp' });
    await withLive(
      id,
      {
        sessionId: id,
        harness: 'claude',
        isAlive: () => true,
        capabilities: { titleSession: true },
        send: async () => {
          throw new Error('Another omp process has this session open.');
        },
      },
      async () => {
        const res = await rename(id, 'Refused name');
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({ error: 'Another omp process has this session open.' });
      },
    );
  });

  test('a recorded chat with no file keeps its rename in harness_sessions', async () => {
    const id = 'acp-rename-recorded';
    await saveHarnessSession({ sessionId: id, harness: 'claude', agentSessionId: id, cwd: '/tmp' });
    const res = await rename(id, 'Recorded rename');
    expect(res.status).toBe(200);
    expect(await storedTitle(id)).toBe('Recorded rename');
  });
});
