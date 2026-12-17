/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useState } from 'preact/hooks';

interface AnalyticsBody {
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
  scanned: number;
}

function formatDuration(ms: number | null): string {
  if (ms === null) return 'unknown';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

/** Settings → Analytics: cross-session run outcomes, duration, tool failures and cost. */
export function AnalyticsSettings() {
  const [data, setData] = useState<AnalyticsBody | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [project, setProject] = useState('');
  const [harness, setHarness] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (project.trim()) params.set('project', project.trim());
      if (harness.trim()) params.set('harness', harness.trim());
      const response = await fetch(`/api/analytics${params.size ? `?${params}` : ''}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to load analytics.');
      setData(body as AnalyticsBody);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }, [harness, project]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportCsv = useCallback(() => {
    const params = new URLSearchParams({ format: 'csv' });
    if (project.trim()) params.set('project', project.trim());
    if (harness.trim()) params.set('harness', harness.trim());
    window.location.assign(`/api/analytics?${params}`);
  }, [harness, project]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <p className="text-[11px] leading-relaxed text-ink/60">
        Run-level rollups from the local transcript index. A run starts at a user message; missing fields are reported as coverage, not zero.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <input
          aria-label="Filter project"
          placeholder="Project path"
          value={project}
          onInput={(e) => setProject(e.currentTarget.value)}
          className="rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink"
        />
        <input
          aria-label="Filter harness"
          placeholder="Harness"
          value={harness}
          onInput={(e) => setHarness(e.currentTarget.value)}
          className="w-32 rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink"
        />
        <button type="button" onClick={() => void load()} className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink">
          {loading ? 'Loading…' : 'Refresh'}
        </button>
        <button type="button" onClick={exportCsv} className="text-[11px] text-ink/60">Export CSV</button>
      </div>
      {error && <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>}
      {!data && loading && <p className="text-[11px] text-ink/60">Reading transcripts…</p>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Runs', String(data.runs)],
              ['Error rate', `${Math.round(data.errorRate * 100)}%`],
              ['p50 / p95', `${formatDuration(data.p50Ms)} / ${formatDuration(data.p95Ms)}`],
              ['Cost', `$${data.costTotal.toFixed(2)}${data.unpricedRuns ? ` · ${data.unpricedRuns} unpriced` : ''}`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-ink/10 bg-paper px-3 py-2">
                <div className="text-[10px] text-ink/55">{label}</div>
                <div className="text-xs font-medium text-ink">{value}</div>
              </div>
            ))}
          </div>
          {data.runs === 0 ? (
            <p className="rounded-lg border border-ink/10 px-3 py-4 text-[11px] text-ink/60">
              No runs indexed yet. The index reads omp transcripts; ACP coverage appears once transcripts exist.
            </p>
          ) : (
            <>
              <section className="rounded-xl border border-ink/10 bg-paper">
                <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Tools</header>
                <ul className="divide-y divide-ink/10">
                  {data.byTool.map((tool) => (
                    <li key={tool.tool} className="flex items-center justify-between px-4 py-2 text-[11px] text-ink/75">
                      <span>{tool.tool}</span>
                      <span>{tool.calls} calls · {tool.failures} failed</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-xl border border-ink/10 bg-paper">
                <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Projects</header>
                <ul className="divide-y divide-ink/10">
                  {data.byProject.map((entry) => (
                    <li key={entry.project || 'unassigned'} className="flex items-center justify-between px-4 py-2 text-[11px] text-ink/75">
                      <span className="truncate">{entry.project || 'Unassigned'}</span>
                      <span>{entry.runs} runs · {entry.errors} errors · ${entry.cost.toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-xl border border-ink/10 bg-paper">
                <header className="border-b border-ink/10 px-4 py-3 text-sm font-semibold text-ink">Coverage</header>
                <ul className="divide-y divide-ink/10">
                  {data.coverage.map((entry) => (
                    <li key={entry.harness} className="flex items-center justify-between px-4 py-2 text-[11px] text-ink/75">
                      <span>{entry.harness}</span>
                      <span>{entry.withTokens}/{entry.runs} with tokens · {entry.withDuration}/{entry.runs} with duration</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
