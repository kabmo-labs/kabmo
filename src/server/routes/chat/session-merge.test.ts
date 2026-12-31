/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The loader must reconcile the two copies of an ACP transcript.
 *
 * `chat_sessions` holds the client's rows; `acp_transcripts` holds the
 * recorder's fold. When a turn's LAST assistant row was still streaming at a
 * mid-turn `message_end`, the client persisted a snapshot of it; the finished
 * `message_end` carries the same row id and `startedAt`, so the loader used to
 * keep the snapshot and the reopened chat showed the last message cut off.
 */

import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { getDb } from '@/server/db.server';
import { loader } from '@/server/routes/chat/session';
import { clearSessionFileCaches } from '@kabmo-labs/kabmo-omp/session-scan/files';

const previousAgentDir = Bun.env.PI_CODING_AGENT_DIR;
const previousXdg = Bun.env.XDG_DATA_HOME;
let agentRoot = '';

beforeEach(async () => {
  agentRoot = await fs.promises.mkdtemp(join(tmpdir(), 'kabmo-acp-merge-'));
  await fs.promises.mkdir(join(agentRoot, 'sessions'), { recursive: true });
  Bun.env.PI_CODING_AGENT_DIR = agentRoot;
  delete Bun.env.XDG_DATA_HOME;
  clearSessionFileCaches();
  delete Bun.env.MOCK;
  await isolateDb();
});

afterEach(async () => {
  clearSessionFileCaches();
  await fs.promises.rm(agentRoot, { recursive: true, force: true });
  await releaseDb();
});

afterAll(() => {
  if (previousAgentDir === undefined) delete Bun.env.PI_CODING_AGENT_DIR;
  else Bun.env.PI_CODING_AGENT_DIR = previousAgentDir;
  if (previousXdg === undefined) delete Bun.env.XDG_DATA_HOME;
  else Bun.env.XDG_DATA_HOME = previousXdg;
});

const CHILD = 'child-merge-1';

async function recordChild(local: unknown[], transcript: unknown[]): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.run(
    `INSERT INTO harness_sessions (session_id, harness, agent_session_id, cwd, title, origin, created_at, updated_at)
     VALUES (?, 'claude', ?, '/tmp', 'Worker task', '', ?, ?)`,
    [CHILD, CHILD, now, now],
  );
  await db.run(
    `INSERT INTO session_relations (session_id, parent_session_id, lifecycle_owner_session_id, visibility, parent_notifications, depth, created_at)
     VALUES (?, 'parent-1', 'parent-1', 'visible', 'auto', 1, ?)`,
    [CHILD, now],
  );
  await db.run(
    'INSERT INTO acp_transcripts (session_id, messages, updated_at) VALUES (?, ?, ?)',
    [CHILD, JSON.stringify(transcript), now],
  );
  await db.run(
    'INSERT INTO chat_sessions (session_id, title, messages, updated_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)',
    [CHILD, `Session ${CHILD}`, JSON.stringify(local)],
  );
}

function load(): Promise<Response> {
  return loader({
    request: new Request(`http://localhost/api/chat/${CHILD}`),
    params: { sessionId: CHILD },
  } as never) as Promise<Response>;
}

describe('chat session loader transcript merge', () => {
  test('a stale local assistant row yields to the recorder’s finished copy', async () => {
    await recordChild(
      [
        { id: 'u1', role: 'user', content: 'do the task' },
        { id: 'a1', role: 'ai', content: 'Penyebab lam', startedAt: 10 },
        { id: 'notice-1', role: 'ai', content: '', notice: 'client notice', startedAt: 11 },
      ],
      [
        { id: 'u1', role: 'user', content: 'do the task', startedAt: 10 },
        {
          id: 'a1',
          role: 'ai',
          content: 'Penyebab lambat adalah N+1 query.',
          startedAt: 10,
          completedAt: 20,
          durationMs: 10,
        },
      ],
    );

    const body = (await (await load()).json()) as {
      session: { messages: Array<{ id: string; role: string; content: string; notice?: string }> };
    };
    const ai = body.session.messages.filter((row) => row.role !== 'user');
    expect(ai.find((row) => row.id === 'a1')?.content).toBe('Penyebab lambat adalah N+1 query.');
    expect(ai.find((row) => row.id === 'notice-1')?.notice).toBe('client notice');
  });
});
