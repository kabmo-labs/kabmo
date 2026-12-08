/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * omp 19.4.9's `job_result` entry: the last frame of a background job whose
 * call returned first. Read from the session, it is the call's final state —
 * an unreadable entry must yield nothing rather than a half-filled frame that
 * would overwrite the call's real result with empty text.
 */

import { describe, expect, test } from 'bun:test';

import { applyJobResults, jobResultFrame, type JobResultTarget } from './job-result';

function entry(data: unknown, customType = 'job_result'): Record<string, unknown> {
  return { type: 'custom', customType, data };
}

describe('jobResultFrame', () => {
  test('reads the call, its output, details and error flag', () => {
    const frame = jobResultFrame(entry({
      toolCallId: 'c1',
      toolName: 'bash',
      result: {
        content: [{ type: 'text', text: 'L1' }, { type: 'image', data: 'A'.repeat(64), mimeType: 'image/png' }, { type: 'text', text: 'L2' }],
        details: { exitCode: 0 },
        isError: true,
      },
    }));
    expect(frame).toMatchObject({
      toolCallId: 'c1',
      toolName: 'bash',
      output: 'L1\nL2',
      details: { exitCode: 0 },
      isError: true,
    });
    expect(frame?.images).toEqual([{ mimeType: 'image/png', dataBase64: 'A'.repeat(64) }]);
  });

  test("drops the embedded-shell trace omp writes into the same details bag", () => {
    const frame = jobResultFrame(entry({
      toolCallId: 'c1',
      toolName: 'bash',
      result: { content: [], details: { exitCode: 1, trace: { units: [], history: [] } } },
    }));
    expect(frame?.details).toEqual({ exitCode: 1 });
  });

  test('an entry naming no call or carrying no frame is ignored', () => {
    expect(jobResultFrame({ type: 'custom', customType: 'tool_execution_start', data: {} })).toBeUndefined();
    expect(jobResultFrame(entry(undefined))).toBeUndefined();
    expect(jobResultFrame(entry({ result: { content: [] } }))).toBeUndefined();
    expect(jobResultFrame(entry({ toolCallId: 'c1', toolName: 'bash' }))).toBeUndefined();
    expect(jobResultFrame(entry({ toolCallId: 'c1', toolName: 'bash', result: 'text' }))).toBeUndefined();
    expect(jobResultFrame({ type: 'message', customType: 'job_result' })).toBeUndefined();
  });

  test('an empty final snapshot reads as empty output, not as an absent field', () => {
    const frame = jobResultFrame(entry({ toolCallId: 'c1', toolName: 'eval', result: { content: [] } }));
    expect(frame?.output).toBe('');
    expect(frame?.details).toBeUndefined();
  });
});

describe('applyJobResults', () => {
  const frame = (callId: string, content: unknown[], result: Record<string, unknown> = {}) => entry({
    toolCallId: callId,
    toolName: 'bash',
    result: { content, ...result },
  });

  test('replaces the early snapshot and keeps the call clock', () => {
    const outputs = new Map<string, JobResultTarget>([
      ['c1', { output: 'L1', details: { async: { state: 'running' } }, startedAt: 1000, durationMs: 5 }],
    ]);
    applyJobResults([frame('c1', [{ type: 'text', text: 'L1\nL2' }], { details: { exitCode: 0 } })], outputs);
    expect(outputs.get('c1')).toEqual({ output: 'L1\nL2', details: { exitCode: 0 }, startedAt: 1000, durationMs: 5 });
  });

  test('an empty frame keeps the output, details and images the call carried', () => {
    const images = [{ mimeType: 'image/png', dataBase64: 'A'.repeat(64) }];
    const outputs = new Map<string, JobResultTarget>([['c1', { output: 'partial', details: { p: 1 }, images }]]);
    applyJobResults([frame('c1', [])], outputs);
    expect(outputs.get('c1')?.output).toBe('partial');
    expect(outputs.get('c1')?.details).toEqual({ p: 1 });
    expect(outputs.get('c1')?.images).toEqual(images);
  });

  test('a frame for another call leaves that call alone and still lands its own', () => {
    const outputs = new Map<string, JobResultTarget>([['c1', { output: 'keep' }]]);
    applyJobResults([frame('c2', [{ type: 'text', text: 'x' }]), entry({})], outputs);
    expect(outputs.get('c1')?.output).toBe('keep');
    expect(outputs.get('c2')?.output).toBe('x');
  });
});
