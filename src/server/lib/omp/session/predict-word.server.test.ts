/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  reportWordPrediction,
  requestWordPrediction,
  WORD_PREDICTION_FEEDBACK_TIMEOUT_MS,
  WORD_PREDICTION_TIMEOUT_MS,
  type WordPredictionProc,
} from '@/server/lib/omp/session/predict-word.server';

interface Call {
  command: { type: string; [key: string]: unknown };
  timeoutMs?: number;
}

function harness(answer: unknown = 'ing'): { proc: WordPredictionProc; calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    proc: {
      sendCommand: async <T>(command: { type: string; [key: string]: unknown }, timeoutMs?: number): Promise<T> => {
        calls.push({ command, timeoutMs });
        return answer as T;
      },
    },
  };
}

describe('requestWordPrediction', () => {
  test('sends the RPC command with the draft and caret', async () => {
    const { proc, calls } = harness('ing');
    expect(await requestWordPrediction(proc, 'fix', 3)).toBe('ing');
    expect(calls).toEqual([{
      command: { type: 'predict_word', text: 'fix', cursor: 3 },
      timeoutMs: WORD_PREDICTION_TIMEOUT_MS,
    }]);
  });

  test('a null, empty or overlong answer is no suggestion', async () => {
    expect(await requestWordPrediction(harness(null).proc, 'fix', 3)).toBeNull();
    expect(await requestWordPrediction(harness('').proc, 'fix', 3)).toBeNull();
    expect(await requestWordPrediction(harness('x'.repeat(501)).proc, 'fix', 3)).toBeNull();
  });
});

describe('reportWordPrediction', () => {
  test('forwards acceptance to the prediction engine', async () => {
    const { proc, calls } = harness(undefined);
    await reportWordPrediction(proc, { text: 'fix', cursor: 3, suggestion: 'ing', accepted: true });
    expect(calls).toEqual([{
      command: { type: 'predict_word_feedback', text: 'fix', cursor: 3, suggestion: 'ing', accepted: true },
      timeoutMs: WORD_PREDICTION_FEEDBACK_TIMEOUT_MS,
    }]);
  });
});
