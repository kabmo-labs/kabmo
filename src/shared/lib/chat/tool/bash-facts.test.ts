/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The `bash` card's background-job chip.
 *
 * omp 19.4.10 made `cmd &` the only way to leave a command running, and puts
 * those jobs in `details.backgroundJobs` instead of the old `details.async`
 * marker. A zero exit code from the call says nothing about them: without the
 * chip a long-lived service looked like a clean one-shot.
 */

import { describe, expect, test } from 'bun:test';
import { bashFacts } from '@/shared/lib/chat/tool/bash-facts';
import type { ToolCallData } from '@kabmo-labs/kabmo-chat/contracts/chat';

function tool(details: Record<string, unknown>): ToolCallData {
  return { id: 'c1', name: 'bash', title: 'bash', type: 'bash', details } as ToolCallData;
}

const published = {
  id: 'job_1',
  token: 1,
  label: 'npm run dev',
  observeOnly: false,
  streams: true,
};

describe('bashFacts — background jobs', () => {
  test('names the job a `cmd &` left running', () => {
    const facts = bashFacts(tool({ exitCode: 0, backgroundJobs: [published] }), false);
    expect(facts).toContainEqual({ kind: 'warn', label: 'background npm run dev', tone: 'warn' });
  });

  test('summarizes several jobs instead of listing them one by one', () => {
    const facts = bashFacts(tool({
      exitCode: 0,
      backgroundJobs: [published, { ...published, id: 'job_2', label: 'worker' }],
    }), false);
    expect(facts).toContainEqual({ kind: 'warn', label: 'background 2 jobs', tone: 'warn' });
  });

  test('keeps the older async marker when no published jobs are reported', () => {
    const facts = bashFacts(tool({ async: { state: 'running', jobId: 'bg_2' } }), false);
    expect(facts).toContainEqual({ kind: 'warn', label: 'background bg_2', tone: 'warn' });
  });
});
