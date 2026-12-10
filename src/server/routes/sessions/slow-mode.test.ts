/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The slow-mode probe answers from a live child only: it must never resume a
 * session just to say whether the provider offers a low-priority tier.
 */

import { afterEach, describe, expect, test } from 'bun:test';
import { getSlowMode } from './slow-mode';

const SESSION = 'slow-session';

afterEach(() => {
  globalThis.__ompSessions?.delete(SESSION);
  delete globalThis.__ompSessions;
});

function request(): Request {
  return new Request(`http://localhost/api/sessions/${SESSION}/slow-mode`);
}

describe('getSlowMode', () => {
  test('reports support and the current state from the live child', async () => {
    globalThis.__ompSessions = new Map([
      [SESSION, {
        isAlive: () => true,
        proc: { sendCommand: async () => ({ slowModeSupported: true, slowModeEnabled: true, slowModeScope: 'session' }) },
      } as never],
    ]);
    const body = await (await getSlowMode({ request: request(), params: { sessionId: SESSION } })).json() as {
      available: boolean;
      supported: boolean;
      enabled: boolean;
      scope: string;
    };
    expect(body).toEqual({ available: true, supported: true, enabled: true, scope: 'session' });
  });

  test('a stopped session is unavailable rather than spawning', async () => {
    const body = await (await getSlowMode({ request: request(), params: { sessionId: SESSION } })).json() as {
      available: boolean;
    };
    expect(body.available).toBe(false);
  });
});
