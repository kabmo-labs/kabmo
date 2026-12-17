/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { getDb } from '@/server/db.server';
import { scanAnalyticsIndex } from '@/server/lib/analytics/index.server';

export interface AnalyticsRunRow {
  session_file: string;
  run_index: number;
  session_id: string;
  project: string;
  harness: string;
  provider: string | null;
  model: string | null;
  started_at: number | null;
  duration_ms: number | null;
  outcome: string;
  tool_calls: number;
  tool_failures: number;
  tools: string;
  tokens: number | null;
  cost_total: number | null;
  unpriced: number;
}

export interface AnalyticsFilters {
  project?: string;
  harness?: string;
  model?: string;
  from?: number;
  to?: number;
}

export interface AnalyticsSummary {
  runs: number;
  finished: number;
  errors: number;
  aborts: number;
  errorRate: number;
  p50Ms: number | null;
  p95Ms: number | null;
  costTotal: number;
  unpricedRuns: number;
  toolCalls: number;
  toolFailures: number;
  toolFailureRate: number;
  byProject: Array<{ project: string; runs: number; errors: number; cost: number }>;
  byModel: Array<{ model: string; runs: number; errors: number; p95Ms: number | null }>;
  byTool: Array<{ tool: string; calls: number; failures: number }>;
  slowest: Array<{ sessionId: string; runIndex: number; durationMs: number; outcome: string; project: string }>;
  coverage: Array<{ harness: string; runs: number; withTokens: number; withDuration: number }>;
}

function percentile(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * fraction) - 1));
  return sorted[index] ?? null;
}

async function readRows(filters: AnalyticsFilters): Promise<AnalyticsRunRow[]> {
  const db = await getDb();
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (filters.project) { where.push('project = ?'); args.push(filters.project); }
  if (filters.harness) { where.push('harness = ?'); args.push(filters.harness); }
  if (filters.model) { where.push('model = ?'); args.push(filters.model); }
  if (filters.from !== undefined) { where.push('started_at >= ?'); args.push(filters.from); }
  if (filters.to !== undefined) { where.push('started_at <= ?'); args.push(filters.to); }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return (await db.all(
    `SELECT session_file, run_index, session_id, project, harness, provider, model, started_at, duration_ms,
            outcome, tool_calls, tool_failures, tools, tokens, cost_total, unpriced
       FROM run_rollup ${clause} ORDER BY started_at DESC LIMIT 20000`,
    args,
  )) as AnalyticsRunRow[];
}

/** Aggregate filtered runs; missing metrics are reported as coverage, not zero-filled. */
export async function queryAnalytics(filters: AnalyticsFilters = {}): Promise<AnalyticsSummary> {
  const rows = await readRows(filters);
  const durations = rows.map((row) => row.duration_ms).filter((value): value is number => typeof value === 'number');
  const toolMap = new Map<string, { calls: number; failures: number }>();
  const projects = new Map<string, { runs: number; errors: number; cost: number }>();
  const models = new Map<string, { runs: number; errors: number; durations: number[] }>();
  const coverage = new Map<string, { runs: number; withTokens: number; withDuration: number }>();
  let finished = 0;
  let errors = 0;
  let aborts = 0;
  let costTotal = 0;
  let unpricedRuns = 0;
  let toolCalls = 0;
  let toolFailures = 0;
  for (const row of rows) {
    if (row.outcome === 'error') errors += 1;
    else if (row.outcome === 'abort') aborts += 1;
    else finished += 1;
    costTotal += row.cost_total ?? 0;
    if (row.unpriced > 0) unpricedRuns += 1;
    toolCalls += row.tool_calls;
    toolFailures += row.tool_failures;
    const project = projects.get(row.project) ?? { runs: 0, errors: 0, cost: 0 };
    project.runs += 1;
    project.errors += row.outcome === 'error' ? 1 : 0;
    project.cost += row.cost_total ?? 0;
    projects.set(row.project, project);
    const modelKey = row.model || 'unknown';
    const model = models.get(modelKey) ?? { runs: 0, errors: 0, durations: [] };
    model.runs += 1;
    model.errors += row.outcome === 'error' ? 1 : 0;
    if (typeof row.duration_ms === 'number') model.durations.push(row.duration_ms);
    models.set(modelKey, model);
    const cov = coverage.get(row.harness) ?? { runs: 0, withTokens: 0, withDuration: 0 };
    cov.runs += 1;
    if (row.tokens !== null) cov.withTokens += 1;
    if (row.duration_ms !== null) cov.withDuration += 1;
    coverage.set(row.harness, cov);
    let tools: Record<string, { calls: number; failures: number }> = {};
    try {
      const parsed = JSON.parse(row.tools || '{}');
      if (parsed && typeof parsed === 'object') tools = parsed;
    } catch {
      tools = {};
    }
    for (const [name, entry] of Object.entries(tools)) {
      if (!entry || typeof entry !== 'object') continue;
      const bucket = toolMap.get(name) ?? { calls: 0, failures: 0 };
      bucket.calls += Number(entry.calls) || 0;
      bucket.failures += Number(entry.failures) || 0;
      toolMap.set(name, bucket);
    }
  }
  const slowest = rows
    .filter((row) => typeof row.duration_ms === 'number')
    .sort((a, b) => (b.duration_ms ?? 0) - (a.duration_ms ?? 0))
    .slice(0, 10)
    .map((row) => ({
      sessionId: row.session_id,
      runIndex: row.run_index,
      durationMs: row.duration_ms ?? 0,
      outcome: row.outcome,
      project: row.project,
    }));
  return {
    runs: rows.length,
    finished,
    errors,
    aborts,
    errorRate: rows.length ? errors / rows.length : 0,
    p50Ms: percentile(durations, 0.5),
    p95Ms: percentile(durations, 0.95),
    costTotal,
    unpricedRuns,
    toolCalls,
    toolFailures,
    toolFailureRate: toolCalls ? toolFailures / toolCalls : 0,
    byProject: [...projects.entries()].map(([project, value]) => ({ project, ...value })).sort((a, b) => b.runs - a.runs),
    byModel: [...models.entries()].map(([model, value]) => ({
      model, runs: value.runs, errors: value.errors, p95Ms: percentile(value.durations, 0.95),
    })).sort((a, b) => b.runs - a.runs),
    byTool: [...toolMap.entries()].map(([tool, value]) => ({ tool, ...value })).sort((a, b) => b.calls - a.calls),
    slowest,
    coverage: [...coverage.entries()].map(([harness, value]) => ({ harness, ...value })),
  };
}

/** Query plus incremental scan, for the route loader. */
export async function refreshAnalytics(filters: AnalyticsFilters = {}): Promise<{ summary: AnalyticsSummary; scanned: number }> {
  const result = await scanAnalyticsIndex();
  return { summary: await queryAnalytics(filters), scanned: result.scanned };
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV export with stable headers and proper escaping. */
export function analyticsCsv(summary: AnalyticsSummary): string {
  const lines = [['metric', 'value']];
  lines.push(['runs', String(summary.runs)]);
  lines.push(['errors', String(summary.errors)]);
  lines.push(['aborts', String(summary.aborts)]);
  lines.push(['error_rate', String(summary.errorRate)]);
  lines.push(['p50_ms', String(summary.p50Ms ?? '')]);
  lines.push(['p95_ms', String(summary.p95Ms ?? '')]);
  lines.push(['cost_total', String(summary.costTotal)]);
  lines.push(['unpriced_runs', String(summary.unpricedRuns)]);
  for (const tool of summary.byTool) {
    lines.push([`tool:${tool.tool}:calls`, String(tool.calls)]);
    lines.push([`tool:${tool.tool}:failures`, String(tool.failures)]);
  }
  return `${lines.map((line) => line.map(csvCell).join(',')).join('\n')}\n`;
}
