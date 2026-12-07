/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one formatter for omp's running-task telemetry (`wait` / `proc://` job
 * rows). Measured against omp 18.13.0's own suffix:
 * `— 90 req · $18.40 · ctx 160K/1M · stage: implementing`.
 */

import { describe, expect, test } from 'bun:test';
import { jobSubject, jobProgressLine, jobProgressParts } from '@/shared/lib/omp/session/job-progress';

const RUNNING = {
  status: 'running',
  requests: 90,
  cost: 18.4,
  contextTokens: 163_840,
  contextWindow: 1_048_576,
  stage: 'implementing',
};

describe('jobProgressParts', () => {
  test('reads every field omp reports on a running task', () => {
    expect(jobProgressParts(RUNNING)).toEqual([
      '90 req',
      '$18.40',
      'ctx 163.8K/1.0M',
      'stage: implementing',
    ]);
  });

  test('a sub-cent spend is reported as a ceiling, not as $0.00', () => {
    expect(jobProgressParts({ status: 'running', cost: 0.004 })).toEqual(['<$0.01']);
    expect(jobProgressParts({ status: 'running', cost: 0.005 })).toEqual(['$0.01']);
  });

  test('context fill without a window prints one number', () => {
    expect(jobProgressParts({ status: 'running', contextTokens: 1_600 })).toEqual(['ctx 1.6K']);
  });

  test('the estimated percent is opt-in, because the wait row already shows it', () => {
    const job = { ...RUNNING, completionPercent: 40 };
    expect(jobProgressParts(job)).not.toContain('~40%');
    expect(jobProgressParts(job, { includePercent: true })).toContain('~40%');
  });

  test('a settled row reports nothing, so a stored snapshot cannot look live', () => {
    expect(jobProgressParts({ ...RUNNING, status: 'completed' })).toEqual([]);
    expect(jobProgressParts({ ...RUNNING, status: undefined })).toEqual([]);
  });

  test('zero values are omissions, not measurements', () => {
    expect(jobProgressParts({ status: 'running', requests: 0, cost: 0 })).toEqual([]);
  });

  test('a multi-line stage is collapsed', () => {
    expect(jobProgressParts({ status: 'running', stage: 'writing\n  the  report' })).toEqual([
      'stage: writing the report',
    ]);
  });

  /**
   * omp 19.4.7 leads its own running-task row with the automatic retry, so a
   * subagent that is only re-sending a failed request does not read as work.
   * `remainingMs` is fixed at snapshot time and the wording distinguishes "still
   * waiting" from "delay over", because the record never says whether the
   * retried request has gone out.
   */
  test('a retrying task leads with the attempt and its countdown', () => {
    const job = {
      status: 'running',
      requests: 7,
      retry: { attempt: 7, maxAttempts: 10, remainingMs: 45_000, errorMessage: 'usage limit reached' },
    };
    expect(jobProgressLine(job)).toBe('retrying 7/10 in 45s: usage limit reached · 7 req');
  });

  test('an elapsed retry says the wait is over without claiming a request went out', () => {
    const retry = { attempt: 7, maxAttempts: 10, remainingMs: 0, errorMessage: 'usage limit reached' };
    expect(jobProgressParts({ status: 'running', retry })).toEqual(['retry 7/10 due, last error: usage limit reached']);
  });

  test('a retry without an error message stays terse', () => {
    expect(jobProgressParts({ status: 'running', retry: { attempt: 2, maxAttempts: 3, remainingMs: 5_000 } })).toEqual([
      'retrying 2/3 in 5.0s',
    ]);
  });

  test('a settled task never reports a retry', () => {
    const retry = { attempt: 7, maxAttempts: 10, remainingMs: 45_000 };
    expect(jobProgressParts({ status: 'completed', retry })).toEqual([]);
  });
});

describe('jobProgressLine', () => {
  test('joins the parts with omp\'s separator', () => {
    expect(jobProgressLine({ ...RUNNING, requests: 90, stage: undefined })).toBe(
      '90 req · $18.40 · ctx 163.8K/1.0M',
    );
  });

  test('is undefined when there is nothing to say', () => {
    expect(jobProgressLine({ status: 'running' })).toBeUndefined();
    expect(jobProgressLine({ status: 'failed', requests: 12 })).toBeUndefined();
  });
});

/**
 * omp 18.15.0 records the caller's `i` intent on the job and leads its own
 * `/jobs` rows with it. Measured with the release's own `snapshotJobs`, given a
 * bash job whose call carried `intent: "Start the dev server"`:
 *
 *   [{ id: 'bg_1', type: 'bash', status: 'running', label: 'bun run dev',
 *      intent: 'Start the dev server', durationMs: 42000 }]
 *
 * The label is still the raw command line, so both lines are drawn: the purpose
 * as the subject, the command beneath it.
 */
describe('jobSubject', () => {
  test('leads with the model\'s intent and keeps the command beneath', () => {
    expect(jobSubject({ intent: 'Start the dev server', label: 'bun run dev' })).toEqual({
      primary: 'Start the dev server',
      secondary: 'bun run dev',
    });
  });

  test('a row without an intent falls back to its label alone', () => {
    // Every `task` job, and every job omp recorded before 18.15.0.
    expect(jobSubject({ label: 'audit the diff' })).toEqual({ primary: 'audit the diff' });
    expect(jobSubject({})).toEqual({ primary: undefined });
  });

  test('a multi-line intent is collapsed to one line', () => {
    expect(jobSubject({ intent: 'Start\nthe dev  server', label: 'bun run dev' }).primary).toBe(
      'Start the dev server',
    );
  });

  test('a blank intent is an absence, not an empty subject', () => {
    expect(jobSubject({ intent: '   ', label: 'bun run dev' })).toEqual({ primary: 'bun run dev' });
  });
});
