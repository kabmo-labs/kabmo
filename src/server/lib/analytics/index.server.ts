/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { statSync } from 'node:fs';
import { basename } from 'node:path';
import { getDb } from '@/server/db.server';
import { getSessionsDir } from '@kabmo-labs/kabmo-omp/paths';
import { parseRunsFromTranscript } from '@/server/lib/analytics/parse.server';

const MAX_FILES = 5000;

interface CursorRow {
  session_file: string;
  size: number;
  mtime_ms: number;
}

/** Re-scan changed omp transcript files into run_rollup. */
export async function scanAnalyticsIndex(root = getSessionsDir()): Promise<{ scanned: number; indexed: number }> {
  const db = await getDb();
  const cursorRows = (await db.all('SELECT session_file, size, mtime_ms FROM analytics_index_file')) as CursorRow[];
  const cursors = new Map(cursorRows.map((row) => [row.session_file, row]));
  let scanned = 0;
  let indexed = 0;
  const seen = new Set<string>();
  const glob = new Bun.Glob('**/*.jsonl');
  try {
    for await (const relative of glob.scan({ cwd: root, onlyFiles: true, followSymlinks: false })) {
      if (seen.size >= MAX_FILES) break;
      const filePath = `${root}/${relative}`;
      seen.add(filePath);
      let stat: ReturnType<typeof statSync>;
      try {
        stat = statSync(filePath);
      } catch {
        continue;
      }
      const cursor = cursors.get(filePath);
      if (cursor && cursor.size === stat.size && cursor.mtime_ms === stat.mtimeMs) continue;
      let text: string;
      try {
        text = await Bun.file(filePath).text();
      } catch {
        continue;
      }
      scanned += 1;
      const runs = parseRunsFromTranscript(text, basename(filePath, '.jsonl'), '');
      await db.run('DELETE FROM run_rollup WHERE session_file = ?', [filePath]);
      for (const run of runs) {
        await db.run(
          `INSERT OR REPLACE INTO run_rollup
           (session_file, run_index, session_id, project, harness, provider, model, started_at, duration_ms, outcome, tool_calls, tool_failures, tools, tokens, cost_total, unpriced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            filePath, run.runIndex, run.sessionId, run.project, run.harness, run.provider, run.model,
            run.startedAt, run.durationMs, run.outcome, run.toolCalls, run.toolFailures,
            JSON.stringify(run.tools), run.tokens, run.costTotal, run.unpriced,
          ],
        );
      }
      await db.run(
        `INSERT INTO analytics_index_file (session_file, size, mtime_ms, indexed_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(session_file) DO UPDATE SET size = excluded.size, mtime_ms = excluded.mtime_ms, indexed_at = excluded.indexed_at`,
        [filePath, stat.size, stat.mtimeMs, Date.now()],
      );
      indexed += runs.length;
    }
  } catch {
    // Missing session root or unreadable file: the caller sees scanned=0.
  }
  for (const cursor of cursorRows) {
    if (seen.has(cursor.session_file)) continue;
    await db.run('DELETE FROM run_rollup WHERE session_file = ?', [cursor.session_file]);
    await db.run('DELETE FROM analytics_index_file WHERE session_file = ?', [cursor.session_file]);
  }
  return { scanned, indexed };
}
