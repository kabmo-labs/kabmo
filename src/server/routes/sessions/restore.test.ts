/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The restore route's HTTP contract: dry-run returns a plan and digest without
 * file contents, apply refuses a stale digest and re-checks conflicts/gaps,
 * missing blobs answer a sentence naming the file, and paths outside the
 * session workspace are 403.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import * as fsp from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { clearSessionFileCaches } from '@kabmo-labs/kabmo-omp/session-scan/files';
import { ChangeJournal } from '@/server/lib/changes/journal.server';
import { restoreBindings, restoreChangesAction } from '@/server/routes/sessions/restore';
import { normalizeRestorePath } from '@/shared/lib/changes/restore-path';

let base = '';
let priorData: string | undefined;
let priorAgent: string | undefined;

beforeAll(async () => {
  priorData = Bun.env.KABMO_DATA_DIR;
  priorAgent = Bun.env.PI_CODING_AGENT_DIR;
  base = await fsp.mkdtemp(path.join(os.tmpdir(), 'kabmo-restore-route-'));
  Bun.env.KABMO_DATA_DIR = path.join(base, 'data');
  const agent = path.join(base, 'agent');
  await fsp.mkdir(agent, { recursive: true });
  Bun.env.PI_CODING_AGENT_DIR = agent;
  clearSessionFileCaches();
});

afterAll(async () => {
  if (priorData === undefined) delete Bun.env.KABMO_DATA_DIR;
  else Bun.env.KABMO_DATA_DIR = priorData;
  if (priorAgent === undefined) delete Bun.env.PI_CODING_AGENT_DIR;
  else Bun.env.PI_CODING_AGENT_DIR = priorAgent;
  clearSessionFileCaches();
  await fsp.rm(base, { recursive: true, force: true });
});

interface Setup {
  workspace: string;
  aPath: string;
  bPath: string;
  cPath: string;
}

async function setupSession(sessionId: string, runId = 'r1'): Promise<Setup> {
  const workspace = path.join(base, sessionId);
  await fsp.mkdir(workspace, { recursive: true });
  const aPath = path.join(workspace, 'a.ts');
  const bPath = path.join(workspace, 'b.ts');
  const cPath = path.join(workspace, 'c.ts');
  await fsp.writeFile(aPath, 'new-a');
  await fsp.writeFile(cPath, 'made-c');
  const journal = new ChangeJournal(sessionId, workspace);
  await journal.recordChange({
    at: 100, runId, runAt: 90, agent: 'Main', tool: 'edit', op: 'update',
    path: aPath, displayPath: 'a.ts', before: 'old-a', after: 'new-a', source: 'tool',
  });
  await journal.recordChange({
    at: 200, runId, runAt: 90, agent: 'Main', tool: 'bash', op: 'delete',
    path: bPath, displayPath: 'b.ts', before: 'gone-b', after: null, source: 'trace',
  });
  await journal.recordChange({
    at: 300, runId, runAt: 90, agent: 'Main', tool: 'write', op: 'create',
    path: cPath, displayPath: 'c.ts', before: null, after: 'made-c', source: 'tool',
  });
  await journal.flush();
  return { workspace, aPath, bPath, cPath };
}

async function post(
  body: unknown,
  sessionId: string | undefined = 'route-basic',
  method = 'POST',
): Promise<{ status: number; body: Record<string, unknown> }> {
  const request = new Request(`http://localhost/api/sessions/${sessionId ?? ''}/changes/restore`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  const params = sessionId === undefined ? {} : { sessionId };
  const response = (await restoreChangesAction({ request, params } as unknown as ActionFunctionArgs)) as Response;
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

function actionsOf(body: Record<string, unknown>): Array<Record<string, unknown>> {
  return Array.isArray(body.actions) ? (body.actions as Array<Record<string, unknown>>) : [];
}

describe('restore route guards and bindings', () => {
  test('exports one POST binding on the restore path', () => {
    expect(restoreBindings.some((binding) =>
      binding.method === 'POST' && binding.path === '/api/sessions/:sessionId/changes/restore'
    )).toBe(true);
  });

  test('rejects wrong method, missing/unsafe ids, invalid bodies and empty scope', async () => {
    expect((await post({ mode: 'dry-run' }, 'route-basic', 'GET')).status).toBe(405);
    expect((await post({ mode: 'dry-run' }, '')).status).toBe(400);
    expect((await post({ mode: 'dry-run' }, '../escape')).status).toBe(404);
    expect((await post({ mode: 'nope', path: 'a.ts' })).status).toBe(400);
    expect((await post({ mode: 'dry-run' })).status).toBe(400);
    expect((await post({ mode: 'dry-run', direction: 'sideways', path: 'a.ts' })).status).toBe(400);
    expect((await post({ mode: 'dry-run', path: 'a.ts', choices: { a: 'clobber' } })).status).toBe(400);
  });
});

describe('dry-run and apply', () => {
  test('dry-run lists writes/deletes without content, apply restores and refuses a stale digest', async () => {
    const sessionId = 'route-basic';
    const { aPath, bPath, cPath } = await setupSession(sessionId);
    const dry = await post({ mode: 'dry-run', runId: 'r1', direction: 'before' }, sessionId);
    expect(dry.status).toBe(200);
    expect(dry.body.success).toBe(true);
    expect(typeof dry.body.planDigest).toBe('string');
    expect(dry.body.summary).toMatchObject({ writes: 2, deletes: 1, conflicts: 0 });
    const actions = actionsOf(dry.body);
    expect(actions.map((a) => `${a.kind}:${a.displayPath}`)).toEqual([
      'write:a.ts', 'write:b.ts', 'delete:c.ts',
    ]);
    for (const action of actions) {
      expect('content' in action).toBe(false);
      expect('priorContent' in action).toBe(false);
    }

    // Missing digest on apply is refused before touching the tree.
    const noDigest = await post({ mode: 'apply', runId: 'r1', direction: 'before' }, sessionId);
    expect(noDigest.status).toBe(400);

    // A workspace edit after the dry-run changes the fresh digest -> 409.
    await fsp.writeFile(aPath, 'drifted');
    const stale = await post({
      mode: 'apply', runId: 'r1', direction: 'before', planDigest: dry.body.planDigest,
    }, sessionId);
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('plan-changed');
    await fsp.writeFile(aPath, 'new-a');

    const applied = await post({
      mode: 'apply', runId: 'r1', direction: 'before', planDigest: dry.body.planDigest,
    }, sessionId);
    expect(applied.status).toBe(200);
    expect(applied.body.success).toBe(true);
    expect(applied.body.mode).toBe('apply');
    expect(actionsOf(applied.body).every((a) => !('content' in a))).toBe(true);
    expect(await fsp.readFile(aPath, 'utf8')).toBe('old-a');
    expect(await fsp.readFile(bPath, 'utf8')).toBe('gone-b');
    await expect(fsp.stat(cPath)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  test('restoring a creation deletes only that file', async () => {
    const sessionId = 'route-create';
    const workspace = path.join(base, sessionId);
    await fsp.mkdir(workspace, { recursive: true });
    const created = path.join(workspace, 'created.ts');
    const sibling = path.join(workspace, 'keep.ts');
    await fsp.writeFile(created, 'new');
    await fsp.writeFile(sibling, 'keep');
    const journal = new ChangeJournal(sessionId, workspace);
    await journal.recordChange({
      at: 10, runId: 'r1', runAt: 5, agent: 'Main', tool: 'write', op: 'create',
      path: created, displayPath: 'created.ts', before: null, after: 'new', source: 'tool',
    });
    await journal.flush();
    const dry = await post({ mode: 'dry-run', runId: 'r1', path: 'created.ts', direction: 'before' }, sessionId);
    expect(dry.status).toBe(200);
    expect(actionsOf(dry.body).map((a) => a.kind)).toEqual(['delete']);
    const applied = await post({
      mode: 'apply', runId: 'r1', path: created, direction: 'before', planDigest: dry.body.planDigest,
    }, sessionId);
    expect(applied.status).toBe(200);
    await expect(fsp.stat(created)).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await fsp.readFile(sibling, 'utf8')).toBe('keep');
  });

  test('a missing blob returns a sentence naming the file and reason', async () => {
    const sessionId = 'route-missing';
    const workspace = path.join(base, sessionId);
    await fsp.mkdir(workspace, { recursive: true });
    const target = path.join(workspace, 'huge.ts');
    await fsp.writeFile(target, 'new');
    const journal = new ChangeJournal(sessionId, workspace);
    await journal.recordChange({
      at: 10, runId: 'r1', runAt: 5, agent: 'Main', tool: 'write', op: 'update',
      path: target, displayPath: 'huge.ts', before: undefined, after: 'new', source: 'tool',
    });
    await journal.flush();

    const dry = await post({ mode: 'dry-run', runId: 'r1', direction: 'before' }, sessionId);
    expect(dry.status).toBe(200);
    const skip = actionsOf(dry.body).find((a) => a.kind === 'skip');
    expect(skip).toMatchObject({
      reason: 'missing-blob',
      detail: 'The journal did not capture the previous content of huge.ts: too large.',
    });
    const applied = await post({
      mode: 'apply', runId: 'r1', direction: 'before', planDigest: dry.body.planDigest,
    }, sessionId);
    expect(applied.status).toBe(409);
    expect(applied.body.code).toBe('missing-blob');
    expect(String(applied.body.error)).toContain('did not capture the previous content of huge.ts: too large');
    expect(await fsp.readFile(target, 'utf8')).toBe('new');
  });

  test('drift conflicts need an explicit per-file choice before apply', async () => {
    const sessionId = 'route-conflict';
    const { aPath } = await setupSession(sessionId);
    await fsp.writeFile(aPath, 'mine');
    const dry = await post({ mode: 'dry-run', runId: 'r1', direction: 'before' }, sessionId);
    expect(dry.status).toBe(200);
    const conflict = actionsOf(dry.body).find((a) => a.kind === 'conflict' && a.path === normalizeRestorePath(aPath));
    expect(conflict).toBeDefined();

    const refused = await post({
      mode: 'apply', runId: 'r1', direction: 'before', planDigest: dry.body.planDigest,
    }, sessionId);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('conflicts');
    expect(await fsp.readFile(aPath, 'utf8')).toBe('mine');

    const applied = await post({
      mode: 'apply', runId: 'r1', direction: 'before', planDigest: dry.body.planDigest,
      choices: { [String(conflict!.path)]: 'overwrite' },
    }, sessionId);
    expect(applied.status).toBe(200);
    expect(await fsp.readFile(aPath, 'utf8')).toBe('old-a');
  });

  test('gaps block apply unless the caller acknowledges incomplete capture', async () => {
    const sessionId = 'route-gaps';
    const { workspace, aPath } = await setupSession(sessionId);
    const journal = new ChangeJournal(sessionId, workspace);
    await journal.recordNote({ at: 150, runId: 'r1', runAt: 90, reason: 'opaque-command', detail: 'bun run format' });
    await journal.flush();
    const dry = await post({ mode: 'dry-run', runId: 'r1', direction: 'before' }, sessionId);
    expect(dry.status).toBe(200);
    expect(dry.body.complete).toBe(false);
    expect((dry.body.gaps as unknown[]).length).toBe(1);
    const refused = await post({
      mode: 'apply', runId: 'r1', direction: 'before', planDigest: dry.body.planDigest,
    }, sessionId);
    expect(refused.status).toBe(409);
    expect(refused.body.code).toBe('incomplete-journal');
    expect(await fsp.readFile(aPath, 'utf8')).toBe('new-a');
    const allowed = await post({
      mode: 'apply', runId: 'r1', direction: 'before', planDigest: dry.body.planDigest, allowIncomplete: true,
    }, sessionId);
    expect(allowed.status).toBe(200);
    expect(await fsp.readFile(aPath, 'utf8')).toBe('old-a');
  });
});

describe('workspace gate', () => {
  test('a path outside the session workspace is refused with 403', async () => {
    const sessionId = 'route-outside';
    await setupSession(sessionId);
    expect((await post({ mode: 'dry-run', runId: 'r1', path: '../escape.ts' }, sessionId)).status).toBe(403);
    expect((await post({ mode: 'dry-run', runId: 'r1', path: '/etc/passwd' }, sessionId)).status).toBe(403);
    expect((await post({ mode: 'apply', runId: 'r1', path: '/etc/passwd', planDigest: 'x' }, sessionId)).status).toBe(403);
  });

  test('a from/to run window selects the same run without a runId', async () => {
    const sessionId = 'route-window';
    await setupSession(sessionId);
    const dry = await post({ mode: 'dry-run', from: 90, to: 310, direction: 'before' }, sessionId);
    expect(dry.status).toBe(200);
    expect(actionsOf(dry.body).map((a) => a.kind).sort()).toEqual(['delete', 'write', 'write']);
  });
});
