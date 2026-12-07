/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The live telemetry omp reports on a RUNNING task row.
 *
 * omp 18.13.0 copies `stage`, `requests`, `cost`, `contextTokens` and
 * `contextWindow` out of a subagent task's progress record into the job
 * snapshot behind `wait` and `read proc://`, which is what lets omp's own card
 * read `5h7m · 90 req · $18.40 · ctx 160K/1M · stage: implementing`. The values
 * exist only while the job runs — omp omits them from a settled row — so a
 * finished row keeps its plain shape.
 *
 * 19.4.7 adds `retry` to the same snapshot and LEADS omp's row with it: a
 * subagent in an automatic retry reports no work, so `retrying 7/10 in 45s:
 * usage limit reached · 7 req` is what tells the reader it is not stuck.
 *
 * Stated once because the wait card and the proc card read the SAME snapshot,
 * and a per-surface formatter is how one of them ends up printing
 * `ctx 163840` beside the other's `ctx 160K`.
 *
 * The FIELDS and their order are omp's; the token rounding is Kabmo's own
 * (`formatCompactTokens`, one decimal above 1000: `163.8K`, `1.0M`) rather than
 * omp's rounded `164K`/`1M`, because every other token label in this console —
 * the context ring, the usage bars — reads that way, and a job row that
 * disagreed with the ring beside it would look like a second measurement.
 */

import { formatCompactTokens } from '@kabmo-labs/kabmo-format/number';
import { formatToolMs } from '@/shared/lib/chat/tool/labels';

/**
 * The automatic retry a RUNNING task is in (omp 19.4.7). `remainingMs` is fixed
 * at snapshot time, so rows built from one snapshot agree on the countdown.
 */
export interface JobRetry {
  attempt: number;
  maxAttempts: number;
  remainingMs: number;
  /** The provider error, already sanitized and capped by omp. */
  errorMessage?: string;
}

/** The progress fields omp reports on a task job. */
export interface JobProgressFields {
  status?: string;
  requests?: number;
  cost?: number;
  contextTokens?: number;
  contextWindow?: number;
  completionPercent?: number;
  stage?: string;
  retry?: JobRetry;
}

export interface JobProgressOptions {
  /** Draw the subagent's self-estimated percent; off where the row already shows it. */
  includePercent?: boolean;
}

/** `$18.40`, or `<$0.01` below half a cent — the same cutoff omp's own row uses. */
function costLabel(cost: number): string | undefined {
  if (!Number.isFinite(cost) || cost <= 0) return undefined;
  return cost < 0.005 ? '<$0.01' : `$${cost.toFixed(2)}`;
}

/**
 * `retrying 7/10 in 45s: usage limit reached`, or `retry 7/10 due, last error:
 * …` once the delay has elapsed.
 *
 * omp 19.4.7 leads its own running-task row with this, because a subagent that
 * is only re-sending a failed request reports no work and read as stuck. The
 * snapshot says nothing about whether the retried request has gone out, so the
 * elapsed case claims only that the wait is over.
 */
function retryLabel(retry: JobRetry): string {
  const error = retry.errorMessage?.trim();
  if (retry.remainingMs > 0) {
    const wait = formatToolMs(retry.remainingMs) || '0ms';
    return `retrying ${retry.attempt}/${retry.maxAttempts} in ${wait}${error ? `: ${error}` : ''}`;
  }
  return `retry ${retry.attempt}/${retry.maxAttempts} due${error ? `, last error: ${error}` : ''}`;
}

/**
 * The progress pieces for one job, in omp's order: retry, requests, cost,
 * context fill, estimated percent, stage.
 *
 * Gated on `status === 'running'` for the same reason omp gates its own
 * suffix: a stored snapshot must never paint a live counter over a row that has
 * already finished.
 */
export function jobProgressParts(job: JobProgressFields, options: JobProgressOptions = {}): string[] {
  if (job.status !== 'running') return [];
  const parts: string[] = [];
  if (job.retry) parts.push(retryLabel(job.retry));
  if (job.requests !== undefined && job.requests > 0) parts.push(`${job.requests} req`);
  if (job.cost !== undefined) {
    const cost = costLabel(job.cost);
    if (cost) parts.push(cost);
  }
  const tokens = formatCompactTokens(job.contextTokens);
  if (tokens) {
    const window = formatCompactTokens(job.contextWindow);
    parts.push(window ? `ctx ${tokens}/${window}` : `ctx ${tokens}`);
  }
  if (options.includePercent && job.completionPercent !== undefined) {
    parts.push(`~${Math.round(job.completionPercent)}%`);
  }
  const stage = job.stage?.replace(/\s+/g, ' ').trim();
  if (stage) parts.push(`stage: ${stage}`);
  return parts;
}

/** The progress line for a job row, or undefined when it has nothing to say. */
export function jobProgressLine(job: JobProgressFields, options: JobProgressOptions = {}): string | undefined {
  const parts = jobProgressParts(job, options);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

/** The two fields a job row leads with. */
export interface JobSubjectFields {
  /** What the job is for, in the MODEL's words — the `i` intent of the call
   *  that started it (omp 18.15.0). Only the tools that start a single job set
   *  it, so a subagent task row never has one. */
  intent?: string;
  /** The raw command line (bash) or the task's own label. */
  label?: string;
}

/**
 * What a job row says: the intent first, the command beneath it.
 *
 * omp 18.15.0 records the caller's `i` intent on the job and leads its own
 * `/jobs` rows with it, because `bun run dev` does not say what the job is FOR.
 * Kabmo drew the label alone, so the purpose the model had already stated was
 * dropped and the raw command stood in for it. Resolved in one place so the
 * `wait` card, the `proc://` card and their fact chips cannot disagree about
 * which line is the subject.
 *
 * `primary` falls back to the label when there is no intent, so a row always
 * has something to draw; `secondary` is only present when both exist (the
 * command is still worth reading, under the purpose it serves).
 */
export function jobSubject(job: JobSubjectFields): { primary?: string; secondary?: string } {
  const intent = job.intent?.replace(/\s+/g, ' ').trim();
  const label = job.label?.trim();
  if (!intent) return { primary: label };
  return { primary: intent, secondary: label };
}
