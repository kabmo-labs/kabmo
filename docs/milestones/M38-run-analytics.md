# Cross-session run analytics

Research, 2026-12-16. Question: the Usage index already aggregates cost and tokens per
day/provider/model/project, and the Context panel shows one session's telemetry. Can Kabmo
answer operational questions across sessions — which project/model is slowest, where tool
calls fail, how often runs end in error or wait on approval, how much a workflow costs —
without rescanning gigabytes of transcripts per question?

Status: **partial** — run rollup schema, omp transcript indexer, aggregate query/CSV route and settings panel landed; ACP/harness transcript coverage and derived retry/wait metrics are owed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Usage rollup | `src/server/lib/usage/index-schema.server.ts` | `usage_rollup` by `(session_file, day, harness, provider, model, project)`: token counts, cost components, records, unpriced |
| Usage report | `src/server/lib/usage/report.server.ts`, `src/server/lib/usage/window.ts` | provider balances, quotas, per-model/per-day tables, time windows |
| Session telemetry | `src/server/routes/telemetry/*`, `src/server/lib/omp/session/telemetry*` | per-session context, cost, raw messages |
| Run state | `session_stream_state` (schema in `src/server/lib/db/schema.ts`), notification feed | stream status, failure, timing for notification duration |
| Change journal | `src/server/lib/changes/*` | per-run file mutations and `call` records with tool names |
| Tool cards / transcript rows | JSONL, `acp_transcripts`, `chat_sessions` | tool call outcomes live in transcripts |

The Usage panel is billing-oriented (provider spend/quota). There is no cross-session view
of run duration, tool failure rates, retries, approval waits, abort rates, or per-run cost
distribution. A naive implementation would re-parse every transcript (the usage index
header measured 3.8–8.0 s for a full scan of 1 227 files / 1 580 MB), so the data must be
built incrementally.

## 2. Metrics and definitions (state once)

Define the vocabulary in one shared module so UI and index agree:

- **Run**: one settled turn cycle from `stream` start to terminal `finish`/`abort`/`error`
  (from `session_stream_state` and its persisted history / transcript markers). A resumed
  session has multiple runs.
- **Duration**: wall time of a run; for live runs until settled, excluded from percentile
  until settled.
- **Outcome**: `finish` (normal), `error` (failed), `abort` (user stopped), `ask` (parked on
  a dialog — an overlap flag, not an exclusive outcome).
- **Tool calls / failures**: per tool name from normalized transcript rows; failure is a
  tool result marked error by the shared normalizer, not a string match on output.
- **Retries**: provider retry frames folded by the existing provider-retry logic.
- **Wait time**: from `ask` event start to answer where timestamps exist.
- **Cost/tokens**: reuse `usage_rollup`; do not silently merge unpriced records.

## 3. Index design

Add an extension to the existing incremental usage index rather than a second scanner:

- `run_rollup { session_file, session_id, project, harness, provider, model, started_at,
  duration_ms, outcome, tool_calls, tool_failures, retries, wait_ms, input, output,
  cache_read, cache_write, total, cost_total, unpriced }` keyed by run identity/offset so
  re-indexing a file replaces its rows (same delete-then-insert rule as `usage_rollup`).
- Incremental cursor reuses `usage_index_file`; bump `USAGE_INDEX_VERSION` and rebuild
  off the request path with progress/health readiness. A malformed transcript line is
  skipped conservatively, not counted as a run.
- Harness parity: omp JSONL, ACP `acp_transcripts`/`acp_frames`, codex rollout. Where a
  harness does not report a field, store `NULL` (unknown), never zero; the UI labels
  coverage per harness.
- If a per-run query needs percentiles, compute in SQL over indexed rows with a window or
  precomputed histogram buckets; keep the read under a stated budget on a real-sized index.

## 4. Product surface

- **A right-panel view or Settings → Analytics page** (a built-in panel harness already
  exists: `src/client/components/workspace/panels/builtin.tsx`, `RIGHT_PANEL_TYPES`): time
  window picker reusing `usage/window.ts`; filters project/harness/model; tiles for runs,
  error rate, p50/p95 duration, spend, tool failure rate; tables by project, model, tool
  (call count, failure count, failure share); a list of slowest/failed runs linking to the
  session at that run.
- **CSV export** of the filtered table for external analysis, served as an attachment via
  the download path (native shells only fetch HTTP URLs; never a client `blob:`).
- **Mock datasets** under `src/client/data/` for `MOCK=true`, matching the shape used by
  other panels; kind labels never invented where harness coverage is unknown.
- Keep the Usage page as billing and this as operational analytics; link between them,
  share the date formatting helpers, do not duplicate the report builder.

## 5. Risks and non-goals

- **Coverage inequality**: ACP harnesses may not report usage or retries; the page must
  show `unknown/N` rather than treating missing as success. Per-harness coverage row.
- **Index cost**: transcript parsing during index backfill can be expensive; batch, yield,
  expose readiness and never block session opens. Measure on the author's 3 GB tree.
- **Definition drift**: the timeline normalizer and the index must share tool-result
  classification; use one shared normalizer module as the transcript search milestone also
  requires.
- **Non-goals**: real-time alerting (see M32 budgets), code-quality metrics, cross-machine
  aggregation, per-user billing.

## 6. Verification plan

1. Index unit tests with synthetic sessions: two runs, error/abort/finish, tool failure
   classification, retry frames, unpriced model, malformed line, re-index replace.
2. Query tests: filters, window edges/timezone, percentile math on a fixed set, CSV
   escaping (commas, quotes, newlines) and attachment headers.
3. Parity test: run detail from analytics matches the session's own Context/Usage numbers
   for omp and one ACP fixture; missing fields render as unknown.
4. Live smoke on a temp server: seed sessions, open the panel on desktop and phone, change
   filters, click a run to open the session, export CSV.
5. Benchmark backfill and one query on a large generated tree; report ms and row counts.

## 7. Recommendation

Extend the existing incremental index with run-level rollups and one shared metric
definition module; surface as an analytics panel with honest coverage labels and CSV
export. Do not start a second scanner.
