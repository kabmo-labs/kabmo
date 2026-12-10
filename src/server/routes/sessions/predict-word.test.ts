/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The HTTP edges of composer ghost text. The RPC command itself is covered by
 * `predict-word.server.test.ts`; these pin the validation and the "no live
 * child" answer, because a route that spawns or throws for a chat with no omp
 * process would make every pause in a brand-new composer noisy.
 */

import { describe, expect, test } from 'bun:test';
import type { ActionFunctionArgs } from '@kabmo-labs/kabmo-http';
import { predictWord, predictWordFeedback } from '@/server/routes/sessions/predict-word';

function args(body: unknown, sessionId = 'session-1', method = 'POST'): ActionFunctionArgs {
  return {
    params: { sessionId },
    request: new Request(`http://localhost/api/sessions/${sessionId}/predict-word`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: method === 'POST' ? JSON.stringify(body) : undefined,
    }),
  } as ActionFunctionArgs;
}

/** The handler's `ActionFunctionArgs` return is `unknown`; a route must be a Response. */
function expectResponse(value: unknown): Response {
  if (!(value instanceof Response)) throw new Error('route handler returned no Response');
  return value;
}

describe('POST /api/sessions/:sessionId/predict-word', () => {
  test('a chat with no live omp child has no suggestion', async () => {
    const response = expectResponse(await predictWord(args({ text: 'fix', cursor: 3 })));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ suffix: null });
  });

  test('rejects a cursor outside the draft', async () => {
    for (const body of [
      { text: 'fix', cursor: 4 },
      { text: 'fix', cursor: -1 },
      { text: 'fix', cursor: 1.5 },
      { text: 7, cursor: 0 },
    ]) {
      const response = expectResponse(await predictWord(args(body)));
      expect(response.status).toBe(400);
    }
  });

  test('rejects a malformed body and an invalid session id', async () => {
    expect(expectResponse(await predictWord(args(null))).status).toBe(400);
    expect(expectResponse(await predictWord(args({ text: 'fix', cursor: 3 }, '..'))).status).toBe(400);
  });

  test('a non-POST verb is a 405', async () => {
    expect(expectResponse(await predictWord(args(undefined, 'session-1', 'GET'))).status).toBe(405);
  });
});

describe('POST /api/sessions/:sessionId/predict-word/feedback', () => {
  test('a chat with no live child reports that nothing was forwarded', async () => {
    const response = expectResponse(await predictWordFeedback(args({
      text: 'fix',
      cursor: 3,
      suggestion: 'ing',
      accepted: true,
    })));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: false });
  });

  test('validates the suggestion and the accepted flag', async () => {
    for (const body of [
      { text: 'fix', cursor: 3, suggestion: 7, accepted: true },
      { text: 'fix', cursor: 3, suggestion: 'ing', accepted: 'yes' },
      { text: 'fix', cursor: 9, suggestion: 'ing', accepted: true },
    ]) {
      expect(expectResponse(await predictWordFeedback(args(body))).status).toBe(400);
    }
  });
});
