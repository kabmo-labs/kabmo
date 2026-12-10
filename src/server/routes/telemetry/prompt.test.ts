/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The live-prompt route: a running child's `get_state` is normalized into the
 * viewer's snapshot, and a session with no child says so instead of inventing
 * a prompt.
 */

import { afterEach, describe, expect, test } from 'bun:test';

import { loader } from '@/server/routes/telemetry/prompt';

const SESSION = 'session-prompt';

function installLive(answer: unknown): void {
  globalThis.__ompSessions = new Map([
    [SESSION, {
      isAlive: () => true,
      proc: { sendCommand: async () => answer },
    } as never],
  ]);
}

afterEach(() => {
  globalThis.__ompSessions?.delete(SESSION);
  delete globalThis.__ompSessions;
});

function request(): Request {
  return new Request(`http://localhost/api/telemetry/prompt?sessionId=${SESSION}`);
}

describe('live prompt telemetry', () => {
  test('returns the system prompt and normalized tool rows', async () => {
    installLive({
      systemPrompt: ['You are a coding agent.', 'Rules: be terse.'],
      dumpTools: [
        { name: 'read', description: 'Read a file', parameters: { type: 'object' } },
        { description: 'no name, dropped' },
      ],
      model: { id: 'm1', provider: 'p1', name: 'Model One' },
      thinkingLevel: 'high',
      contextUsage: { tokens: 100, contextWindow: 1000, percent: 10 },
    });

    const response = await loader({ request: request(), params: {} });
    const body = await response.json() as {
      available: boolean;
      systemPrompt: string[];
      tools: { name: string; description: string }[];
      model: { id: string };
      thinkingLevel: string;
    };

    expect(response.status).toBe(200);
    expect(body.available).toBe(true);
    expect(body.systemPrompt).toEqual(['You are a coding agent.', 'Rules: be terse.']);
    expect(body.tools.map((tool) => tool.name)).toEqual(['read']);
    expect(body.tools[0].description).toBe('Read a file');
    expect(body.model.id).toBe('m1');
    expect(body.thinkingLevel).toBe('high');
  });

  test('a session with no live child is unavailable, not fabricated', async () => {
    const response = await loader({ request: request(), params: {} });
    const body = await response.json() as { available: boolean; reason: string };
    expect(body.available).toBe(false);
    expect(body.reason).toContain('not running');
  });

  test('a missing session id is a 400', async () => {
    const response = await loader({
      request: new Request('http://localhost/api/telemetry/prompt'),
      params: {},
    });
    expect(response.status).toBe(400);
  });
});