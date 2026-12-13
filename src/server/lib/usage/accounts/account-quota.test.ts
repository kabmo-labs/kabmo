/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The saved-account aggregator: every account in the harness is read, the idle
 * ones included, and one account's failure stays on that account.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { removeDir } from '@/test-support/remove-dir';
import { createHarnessAccount, listHarnessAccounts } from '@kabmo-labs/kabmo-harness/account-store';
import {
  buildHarnessAccountUsage,
  invalidateHarnessAccountUsageCache,
} from '@/server/lib/usage/accounts/account-quota.server';

const dirs: string[] = [];
const saved = {
  data: Bun.env.KABMO_DATA_DIR,
  fetch: Bun.fetch,
};

function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

beforeAll(async () => {
  await isolateDb();
  Bun.env.KABMO_DATA_DIR = tempDir('kabmo-account-quota-');
});

afterAll(async () => {
  globalThis.fetch = saved.fetch;
  if (saved.data === undefined) delete Bun.env.KABMO_DATA_DIR;
  else Bun.env.KABMO_DATA_DIR = saved.data;
  await releaseDb();
  for (const dir of dirs.splice(0)) removeDir(dir);
});

beforeEach(() => {
  globalThis.fetch = saved.fetch;
  invalidateHarnessAccountUsageCache();
});

function writeClaudeLogin(home: string, token: string): void {
  fs.writeFileSync(
    path.join(home, '.credentials.json'),
    JSON.stringify({ claudeAiOauth: { accessToken: token, expiresAt: Date.now() + 60_000 } }),
  );
}

describe('buildHarnessAccountUsage', () => {
  test('reads the selected and idle account, each with its own windows', async () => {
    const first = await createHarnessAccount('claude', 'Selected');
    const second = await createHarnessAccount('claude', 'Idle');
    const accounts = await listHarnessAccounts();
    writeClaudeLogin(accounts.accounts.find((account) => account.id === first.createdId)!.homePath, 'token-selected');
    writeClaudeLogin(accounts.accounts.find((account) => account.id === second.createdId)!.homePath, 'token-idle');

    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const token = new Headers(init?.headers).get('authorization');
      return Response.json({
        five_hour: { utilization: token === 'Bearer token-selected' ? 10 : 80 },
      });
    }) as typeof fetch;

    const usage = await buildHarnessAccountUsage({ force: true });
    const readings = usage.get('anthropic') ?? [];
    expect(readings).toHaveLength(2);
    expect(readings.filter((reading) => reading.active)).toHaveLength(1);
    expect(readings.every((reading) => reading.signedIn)).toBe(true);
    expect(readings.every((reading) => reading.limits.length === 1)).toBe(true);
    const active = readings.find((reading) => reading.active);
    expect(active?.label).toBe('Selected');
  });

  test("one account's 401 does not erase the other account's windows", async () => {
    const accounts = await listHarnessAccounts();
    const [first, second] = accounts.accounts.filter((account) => account.harness === 'claude');
    writeClaudeLogin(first!.homePath, 'token-rejected');
    writeClaudeLogin(second!.homePath, 'token-ok');
    invalidateHarnessAccountUsageCache();

    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      const token = new Headers(init?.headers).get('authorization');
      if (token === 'Bearer token-rejected') return new Response('', { status: 401 });
      return Response.json({ five_hour: { utilization: 25 } });
    }) as typeof fetch;

    const readings = (await buildHarnessAccountUsage({ force: true })).get('anthropic') ?? [];
    expect(readings).toHaveLength(2);
    expect(readings.find((reading) => reading.label === 'Selected')?.error).toContain('sign-in command');
    expect(readings.find((reading) => reading.label === 'Idle')?.limits).toHaveLength(1);
  });
});
