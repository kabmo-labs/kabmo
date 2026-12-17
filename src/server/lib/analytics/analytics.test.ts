/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDb } from '@/server/db.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';
import { ensureAnalyticsSchema } from '@/server/lib/analytics/schema.server';
import { scanAnalyticsIndex } from '@/server/lib/analytics/index.server';
import { analyticsCsv, queryAnalytics } from '@/server/lib/analytics/query.server';

let dir: string;

beforeEach(async () => {
  await isolateDb();
  await ensureAnalyticsSchema(await getDb());
  dir = mkdtempSync(join(tmpdir(), 'kabmo-analytics-'));
});

afterEach(async () => {
  await releaseDb();
  removeDir(dir);
});

function entry(value: Record<string, unknown>): string {
  return JSON.stringify(value);
}

describe('run analytics', () => {
  test('indexes runs, tool failures, abort outcomes and cost from a transcript', async () => {
    const lines = [
      entry({ type: 'session', id: 's1', cwd: '/work/demo', timestamp: '2026-12-17T00:00:00.000Z' }),
      entry({ type: 'message', id: 'u1', timestamp: '2026-12-17T00:00:01.000Z', message: { role: 'user', content: 'fix it' } }),
      entry({
        type: 'message', id: 'a1', timestamp: '2026-12-17T00:00:03.000Z',
        message: {
          role: 'assistant', provider: 'p', model: 'm',
          content: [{ type: 'toolCall', id: 'c1', name: 'bash', arguments: { command: 'false' } }],
          usage: { input: 10, output: 5, totalTokens: 15, cost: { total: 0.01 } },
        },
      }),
      entry({ type: 'message', id: 'r1', timestamp: '2026-12-17T00:00:04.000Z', message: { role: 'toolResult', toolCallId: 'c1', isError: true, content: [{ type: 'text', text: 'boom' }] } }),
      entry({ type: 'message', id: 'u2', timestamp: '2026-12-17T00:00:10.000Z', message: { role: 'user', content: 'stop' } }),
      entry({ type: 'message', id: 'a2', timestamp: '2026-12-17T00:00:12.000Z', message: { role: 'assistant', content: [{ type: 'text', text: 'partial' }], stopReason: 'aborted' } }),
      '{"type":"message","id":"torn',
    ];
    writeFileSync(join(dir, 'session-one.jsonl'), lines.join('\n'));

    const scan = await scanAnalyticsIndex(dir);
    expect(scan.scanned).toBe(1);
    expect(scan.indexed).toBe(2);

    const summary = await queryAnalytics();
    expect(summary.runs).toBe(2);
    expect(summary.aborts).toBe(1);
    expect(summary.finished).toBe(1);
    expect(summary.toolCalls).toBe(1);
    expect(summary.toolFailures).toBe(1);
    expect(summary.costTotal).toBeCloseTo(0.01);
    expect(summary.p95Ms).toBe(3000);
    expect(summary.byProject[0]).toMatchObject({ project: '/work/demo', runs: 2 });
    expect(summary.byTool[0]).toEqual({ tool: 'bash', calls: 1, failures: 1 });
    expect(summary.coverage[0]).toMatchObject({ harness: 'omp-rpc', runs: 2, withTokens: 1, withDuration: 2 });

    const csv = analyticsCsv(summary);
    expect(csv).toContain('tool:bash:calls,1');
    expect(csv).toContain('tool:bash:failures,1');
  });

  test('re-index replaces runs and filters apply', async () => {
    writeFileSync(join(dir, 'session-two.jsonl'), [
      entry({ type: 'session', cwd: '/work/other' }),
      entry({ type: 'message', timestamp: 1000, message: { role: 'user', content: 'hi' } }),
      entry({ type: 'message', timestamp: 1500, message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }], model: 'm1' } }),
    ].join('\n'));
    await scanAnalyticsIndex(dir);
    const once = await queryAnalytics();
    expect(once.runs).toBe(1);
    expect(once.p50Ms).toBe(500);
    const filtered = await queryAnalytics({ project: '/nope' });
    expect(filtered.runs).toBe(0);
    await scanAnalyticsIndex(dir);
    expect((await queryAnalytics()).runs).toBe(1);
  });
});
