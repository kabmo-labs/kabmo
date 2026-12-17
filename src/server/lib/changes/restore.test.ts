/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The restore executor against a real temp workspace: planning from journal
 * blobs, atomic apply, journal note + restore change records, realtime signal,
 * plan-changed / missing-blob / busy refusals and drift choices.
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import * as fsp from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { onRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { clearSessionFileCaches } from '@kabmo-labs/kabmo-omp/session-scan/files';
import { ChangeJournal } from '@/server/lib/changes/journal.server';
import { journalPath } from '@/server/lib/changes/paths.server';
import { parseJournalLine, type JournalRecord } from '@/server/lib/changes/records';
import { readSessionChangeDiff } from '@/server/lib/changes/reader.server';
import { applySessionRestore, prepareSessionRestore } from '@/server/lib/changes/restore.server';
import { normalizeRestorePath } from '@/shared/lib/changes/restore-path';

let base = '';
let dataDir = '';
let agentDir = '';
let priorData: string | undefined;
let priorAgent: string | undefined;

beforeAll(async () => {
  priorData = Bun.env.KABMO_DATA_DIR;
  priorAgent = Bun.env.PI_CODING_AGENT_DIR;
  base = await fsp.mkdtemp(path.join(os.tmpdir(), 'kabmo-restore-exec-'));
  dataDir = path.join(base, 'data');
  agentDir = path.join(base, 'agent');
  await fsp.mkdir(agentDir, { recursive: true });
  Bun.env.KABMO_DATA_DIR = dataDir;
  Bun.env.PI_CODING_AGENT_DIR = agentDir;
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

async function readJournal(sessionId: string): Promise<JournalRecord[]> {
  const text = await Bun.file(journalPath(sessionId)).text();
  return text.split('\n').map(parseJournalLine).filter((line): line is JournalRecord => line !== null);
}

/** A run that modified a.ts (old→new), deleted b.ts and created c.ts. */
async function setupSession(sessionId: string, runId = 'r1'): Promise<{
  workspace: string;
  aPath: string;
  bPath: string;
  cPath: string;
}> {
  const workspace = path.join(base, sessionId);
  await fsp.mkdir(workspace, { recursive: true });
  const aPath = path.join(workspace, 'a.ts');
  const bPath = path.join(workspace, 'b.ts');
  const cPath = path.join(workspace, 'c.ts');
  await fsp.writeFile(aPath, 'new-a');
  await fsp.chmod(aPath, 0o600);
  await fsp.writeFile(cPath, 'made-c');
  const journal = new ChangeJournal(sessionId, workspace);
  await journal.recordChange({
    at: 100, runId, runAt: 90, toolCallId: 'call-1', agent: 'Main', tool: 'edit', op: 'update',
    path: aPath, displayPath: 'a.ts', before: 'old-a', after: 'new-a', source: 'tool',
  });
  await journal.recordChange({
    at: 200, runId, runAt: 90, toolCallId: 'call-2', agent: 'Main', tool: 'bash', op: 'delete',
    path: bPath, displayPath: 'b.ts', before: 'gone-b', after: null, source: 'trace',
  });
  await journal.recordChange({
    at: 300, runId, runAt: 90, toolCallId: 'call-3', agent: 'Main', tool: 'write', op: 'create',
    path: cPath, displayPath: 'c.ts', before: null, after: 'made-c', source: 'tool',
  });
  await journal.flush();
  return { workspace, aPath, bPath, cPath };
}

describe('prepareSessionRestore', () => {
  test('plans writes and deletes for a run before state without leaking content', async () => {
    const { workspace, aPath } = await setupSession('exec-prepare');
    const prepared = await prepareSessionRestore('exec-prepare', { scope: { runId: 'r1' }, direction: 'before' });
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) throw new Error(prepared.error);
    expect(prepared.root).toBe(normalizeRestorePath(workspace)!);
    expect(prepared.plan.actions.map((a) => `${a.kind}:${a.displayPath}`)).toEqual([
      'write:a.ts',
      'write:b.ts',
      'delete:c.ts',
    ]);
    expect(prepared.plan.summary).toMatchObject({ writes: 2, deletes: 1, conflicts: 0 });
    expect(prepared.planDigest).toMatch(/^[0-9a-f]{64}$/);
    expect(aPath).toContain(workspace);
  });

  test('a run-level dry-run reports journal gaps from notes', async () => {
    const { workspace } = await setupSession('exec-gaps');
    const journal = new ChangeJournal('exec-gaps', workspace);
    await journal.recordNote({ at: 150, runId: 'r1', runAt: 90, reason: 'opaque-command', detail: 'sed -i s/a/b/ a.ts' });
    await journal.flush();
    const prepared = await prepareSessionRestore('exec-gaps', { scope: { runId: 'r1' }, direction: 'before' });
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) throw new Error(prepared.error);
    expect(prepared.plan.complete).toBe(false);
    expect(prepared.plan.gaps).toHaveLength(1);
    expect(prepared.plan.gaps[0]?.reason).toBe('opaque-command');
  });
});

describe('applySessionRestore', () => {
  test('restores every file byte-for-byte, keeps mode, journals the restore and signals realtime', async () => {
    const sessionId = 'exec-apply';
    const { workspace, aPath, bPath, cPath } = await setupSession(sessionId);
    const prepared = await prepareSessionRestore(sessionId, { scope: { runId: 'r1' }, direction: 'before' });
    if (!prepared.ok) throw new Error(prepared.error);

    const signals: string[] = [];
    const stop = onRealtimeSignal((event) => signals.push(event.signal));
    let applied;
    try {
      applied = await applySessionRestore(sessionId, {
        scope: { runId: 'r1' }, direction: 'before', planDigest: prepared.planDigest,
      });
    } finally {
      stop();
    }
    expect(applied.ok).toBe(true);
    if (!applied.ok) throw new Error(applied.error);
    expect(applied.applied.map((a) => `${a.kind}:${a.displayPath}`)).toEqual([
      'write:a.ts', 'write:b.ts', 'delete:c.ts',
    ]);

    expect(await fsp.readFile(aPath, 'utf8')).toBe('old-a');
    expect(await fsp.readFile(bPath, 'utf8')).toBe('gone-b');
    await expect(fsp.stat(cPath)).rejects.toMatchObject({ code: 'ENOENT' });
    if (process.platform !== 'win32') expect((await fsp.stat(aPath)).mode & 0o777).toBe(0o600);
    expect(signals).toContain('workspace-dirty');

    const lines = await readJournal(sessionId);
    const note = lines.find((line) => line.type === 'note' && line.source === 'restore');
    expect(note).toMatchObject({
      type: 'note',
      reason: 'restore',
      source: 'restore',
      direction: 'before',
      tool: 'edit',
      agent: 'Main',
    });
    if (!note || note.type !== 'note') throw new Error('expected restore note');
    expect(note.paths).toContain(aPath);
    const restoreChanges = lines.filter((line) => line.type === 'change' && line.source === 'restore');
    expect(restoreChanges).toHaveLength(3);
    expect(restoreChanges.find((line) => line.type === 'change' && line.path === aPath)).toMatchObject({
      tool: 'edit', agent: 'Main', toolCallId: 'call-1', op: 'update',
    });

    const at = applied.journalNoteAt!;
    const diff = await readSessionChangeDiff(sessionId, aPath, at, at);
    expect(diff?.oldContent).toBe('new-a');
    expect(diff?.newContent).toBe('old-a');
    expect(diff?.unavailable).toBe(false);
    expect(await fsp.readFile(path.join(workspace, 'a.ts'), 'utf8')).toBe('old-a');
  });

  test('apply refuses when the workspace drifted since the dry-run', async () => {
    const sessionId = 'exec-plan-changed';
    const { aPath } = await setupSession(sessionId);
    const prepared = await prepareSessionRestore(sessionId, { scope: { runId: 'r1' }, direction: 'before' });
    if (!prepared.ok) throw new Error(prepared.error);
    await fsp.writeFile(aPath, 'moved-between');
    const applied = await applySessionRestore(sessionId, {
      scope: { runId: 'r1' }, direction: 'before', planDigest: prepared.planDigest,
    });
    expect(applied.ok).toBe(false);
    if (applied.ok) throw new Error('expected refusal');
    expect(applied.status).toBe(409);
    expect(applied.code).toBe('plan-changed');
    expect(await fsp.readFile(aPath, 'utf8')).toBe('moved-between');
  });

  test('unresolved drift is a conflict; per-file overwrite and backup are explicit', async () => {
    const sessionId = 'exec-conflict';
    const { aPath } = await setupSession(sessionId);
    await fsp.writeFile(aPath, 'mine');

    const first = await prepareSessionRestore(sessionId, { scope: { runId: 'r1' }, direction: 'before' });
    if (!first.ok) throw new Error(first.error);
    expect(first.plan.actions.find((a) => a.path === normalizeRestorePath(aPath))).toMatchObject({ kind: 'conflict' });
    const refused = await applySessionRestore(sessionId, {
      scope: { runId: 'r1' }, direction: 'before', planDigest: first.planDigest,
    });
    expect(refused.ok).toBe(false);
    if (refused.ok) throw new Error('expected conflict refusal');
    expect(refused.code).toBe('conflicts');
    expect(await fsp.readFile(aPath, 'utf8')).toBe('mine');

    // The workspace fingerprint ignores conflict choices, so the same digest
    // applies the explicit overwrite/backup decision.
    const overwritten = await applySessionRestore(sessionId, {
      scope: { runId: 'r1' }, direction: 'before',
      planDigest: first.planDigest,
      choices: { [normalizeRestorePath(aPath)!]: 'overwrite' },
    });
    expect(overwritten.ok).toBe(true);
    expect(await fsp.readFile(aPath, 'utf8')).toBe('old-a');

    const backupSession = 'exec-backup';
    const backupFiles = await setupSession(backupSession);
    await fsp.writeFile(backupFiles.aPath, 'mine');
    const backupPlan = await prepareSessionRestore(backupSession, {
      scope: { runId: 'r1' }, direction: 'before', backupSuffix: 'test',
    });
    if (!backupPlan.ok) throw new Error(backupPlan.error);
    const backed = await applySessionRestore(backupSession, {
      scope: { runId: 'r1' }, direction: 'before',
      planDigest: backupPlan.planDigest,
      backupSuffix: 'test',
      choices: { [normalizeRestorePath(backupFiles.aPath)!]: 'backup' },
    });
    expect(backed.ok).toBe(true);
    expect(await fsp.readFile(backupFiles.aPath, 'utf8')).toBe('old-a');
    expect(await fsp.readFile(`${backupFiles.aPath}.restore-backup-test`, 'utf8')).toBe('mine');
  });

  test('a missing previous blob is refused by a sentence naming the file and reason', async () => {
    const sessionId = 'exec-missing';
    const workspace = path.join(base, sessionId);
    await fsp.mkdir(workspace, { recursive: true });
    const target = path.join(workspace, 'too-big.ts');
    await fsp.writeFile(target, 'new');
    const journal = new ChangeJournal(sessionId, workspace);
    await journal.recordChange({
      at: 100, runId: 'r1', runAt: 90, agent: 'Main', tool: 'write', op: 'update',
      path: target, displayPath: 'too-big.ts', before: undefined, after: 'new', source: 'tool',
    });
    await journal.flush();

    const prepared = await prepareSessionRestore(sessionId, { scope: { runId: 'r1' }, direction: 'before' });
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) throw new Error(prepared.error);
    const skip = prepared.plan.actions.find((a) => a.kind === 'skip');
    expect(skip).toMatchObject({
      kind: 'skip',
      reason: 'missing-blob',
      detail: 'The journal did not capture the previous content of too-big.ts: too large.',
    });
    const applied = await applySessionRestore(sessionId, {
      scope: { runId: 'r1' }, direction: 'before', planDigest: prepared.planDigest,
    });
    expect(applied.ok).toBe(false);
    if (applied.ok) throw new Error('expected refusal');
    expect(applied.status).toBe(409);
    expect(applied.code).toBe('missing-blob');
    expect(applied.error).toContain('did not capture the previous content of too-big.ts: too large');
    expect(await fsp.readFile(target, 'utf8')).toBe('new');
  });

  test('a symlink target is refused and the linked file outside is untouched', async () => {
    if (process.platform === 'win32') return;
    const sessionId = 'exec-symlink';
    const workspace = path.join(base, sessionId);
    await fsp.mkdir(workspace, { recursive: true });
    const outside = path.join(base, 'outside-target.txt');
    await fsp.writeFile(outside, 'outside-original');
    const link = path.join(workspace, 'link.ts');
    await fsp.symlink(outside, link);
    const journal = new ChangeJournal(sessionId, workspace);
    await journal.recordChange({
      at: 100, runId: 'r1', runAt: 90, agent: 'Main', tool: 'edit', op: 'update',
      path: link, displayPath: 'link.ts', before: 'old', after: 'new', source: 'tool',
    });
    await journal.flush();
    const prepared = await prepareSessionRestore(sessionId, { scope: { runId: 'r1' }, direction: 'before' });
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) throw new Error(prepared.error);
    expect(prepared.plan.actions[0]).toMatchObject({ kind: 'skip', reason: 'symlink' });
    const applied = await applySessionRestore(sessionId, {
      scope: { runId: 'r1' }, direction: 'before', planDigest: prepared.planDigest,
    });
    expect(applied.ok).toBe(false);
    if (applied.ok) throw new Error('expected symlink refusal');
    expect(applied.status).toBe(409);
    expect(applied.code).toBe('restore-blocked');
    expect(await fsp.readFile(outside, 'utf8')).toBe('outside-original');
  });

  test('a running session must be idle or confirmed before apply', async () => {
    const sessionId = 'exec-busy';
    await setupSession(sessionId);
    const prepared = await prepareSessionRestore(sessionId, { scope: { runId: 'r1' }, direction: 'before' });
    if (!prepared.ok) throw new Error(prepared.error);
    const host = globalThis as unknown as { __ompSessions?: Map<string, unknown> };
    const prior = host.__ompSessions;
    const fake = { isAlive: () => true, isRunning: () => true };
    host.__ompSessions = new Map([[sessionId, fake]]);
    try {
      const refused = await applySessionRestore(sessionId, {
        scope: { runId: 'r1' }, direction: 'before', planDigest: prepared.planDigest,
      });
      expect(refused.ok).toBe(false);
      if (refused.ok) throw new Error('expected busy refusal');
      expect(refused.status).toBe(409);
      expect(refused.code).toBe('session-busy');
      const confirmed = await applySessionRestore(sessionId, {
        scope: { runId: 'r1' }, direction: 'before', planDigest: prepared.planDigest, confirmBusy: true,
      });
      expect(confirmed.ok).toBe(true);
    } finally {
      if (prior === undefined) delete host.__ompSessions;
      else host.__ompSessions = prior;
    }
  });
});
