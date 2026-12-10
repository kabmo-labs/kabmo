/**
 * @license
 * SPDX-License-Identifier: MIT
 *
 * The secret store's list contract and its input validation: a name that could
 * become a CLI flag never reaches the spawn.
 */

import { describe, expect, test } from 'bun:test';
import { mutateSecrets, parseList } from './secrets';

describe('parseList', () => {
  test('reads the storage line and the name/timestamp rows', () => {
    const parsed = parseList('storage: agent.db (OS keychain unavailable)\ndeploy\t2026-12-10T00:00:00.000Z\n');
    expect(parsed.storage).toBe('agent.db (OS keychain unavailable)');
    expect(parsed.secrets).toEqual([{ name: 'deploy', updatedAt: '2026-12-10T00:00:00.000Z' }]);
  });

  test('an empty store has no rows', () => {
    expect(parseList('storage: OS keychain\n').secrets).toEqual([]);
  });
});

describe('mutateSecrets validation', () => {
  test('a leading dash is refused before any spawn', async () => {
    const response = await mutateSecrets({
      request: new Request('http://localhost/api/settings/secrets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'add', name: '-oops', value: 'x' }),
      }),
      params: {},
    }) as Response;
    expect(response.status).toBe(400);
    const body = await response.json() as { error: string };
    expect(body.error).toContain('Use a name');
  });

  test('a missing value is refused', async () => {
    const response = await mutateSecrets({
      request: new Request('http://localhost/api/settings/secrets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'add', name: 'deploy', value: '' }),
      }),
      params: {},
    }) as Response;
    expect(response.status).toBe(400);
  });
});
