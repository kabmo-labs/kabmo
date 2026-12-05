/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Accounts: root login, member login, the self-only list, password reset and
 * workspace sharing. Runs against a throwaway database and data directory
 * because `initAuth` and the account cache are process-wide.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { isolateDb, releaseDb } from '@/test-support/isolated-db';
import { getDb } from '@/server/db.server';
import { initAccounts, resetAccountCacheForTests, createAccount } from '@kabmo-labs/kabmo-auth/server/accounts';
import { initAuth, loadAuthConfig, authenticatedAccount } from '@/server/lib/auth/guard';
import { action as login } from '@/server/routes/auth/login';
import { resetLoginRateLimits } from '@kabmo-labs/kabmo-auth/server/rate-limit';
import { loader as state } from '@/server/routes/auth/state';
import { action as accountsAction, loader as accountsLoader } from '@/server/routes/accounts/management';
import { action as sharesAction } from '@/server/routes/folders/shares';
import { registerWorkspaceFolder } from '@/server/lib/workspace/register-folder.server';
import { accessibleFolderRows } from '@/server/lib/workspace/access.server';

const PASSWORD = 'root-password-1';
let dataDir = '';
let rootCookie = '';

function post(url: string, body: unknown, cookie?: string): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}

function cookieOf(response: Response): string {
  const header = response.headers.get('set-cookie') ?? '';
  const match = /(omp_session(?:_\d+)?)=([^;]*)/.exec(header);
  return match ? `${match[1]}=${match[2]}` : '';
}

async function body(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

beforeEach(async () => {
  await isolateDb();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-accounts-'));
  Bun.env.KABMO_DATA_DIR = dataDir;
  Bun.env.SYNC_WORKSPACE = 'false';
  resetLoginRateLimits();
  await initAuth(PASSWORD);
  await initAccounts();
  const response = (await login({
    request: post('http://localhost/api/auth/login', { password: PASSWORD }),
  } as never)) as Response;
  rootCookie = cookieOf(response);
});

afterEach(async () => {
  await initAuth(null);
  resetAccountCacheForTests();
  delete Bun.env.KABMO_DATA_DIR;
  delete Bun.env.SYNC_WORKSPACE;
  fs.rmSync(dataDir, { recursive: true, force: true });
  await releaseDb();
});

describe('accounts', () => {
  test('the root password still logs in the root account with no picker', async () => {
    expect(rootCookie).toContain('omp_session');
    const res = (await state({
      request: new Request('http://localhost/api/auth/state', { headers: { cookie: rootCookie } }),
    } as never)) as Response;
    expect(await body(res)).toEqual({ required: true, authenticated: true });
  });

  test('a member exists, signs in, and sees only itself in settings', async () => {
    const created = (await accountsAction({
      request: post('http://localhost/api/accounts', { name: 'Alice', password: 'alice-password' }, rootCookie),
      params: {},
    } as never)) as Response;
    expect(created.status).toBe(201);

    const memberLogin = (await login({
      request: post('http://localhost/api/auth/login', { accountId: 'missing', password: 'alice-password' }),
    } as never)) as Response;
    expect(memberLogin.status).toBe(401);

    const list = await accountsLoader({
      request: new Request('http://localhost/api/accounts', { headers: { cookie: rootCookie } }),
    } as never) as Response;
    const payload = await body(list);
    const accounts = payload.accounts as Array<{ id: string; name: string }>;
    const alice = accounts.find((entry) => entry.name === 'Alice');
    expect(alice).toBeTruthy();

    const aliceLogin = (await login({
      request: post('http://localhost/api/auth/login', { accountId: alice!.id, password: 'alice-password' }),
    } as never)) as Response;
    expect(aliceLogin.status).toBe(200);
    const aliceCookie = cookieOf(aliceLogin);
    const self = await accountsLoader({
      request: new Request('http://localhost/api/accounts', { headers: { cookie: aliceCookie } }),
    } as never) as Response;
    expect((await body(self)).accounts).toEqual([expect.objectContaining({ id: alice!.id, name: 'Alice' })]);
  });

  test('a member token carries its account and a reset invalidates it', async () => {
    const create = await createAccount({
      name: 'Bob',
      password: 'bob-password',
      sessionSecret: loadAuthConfig()!.sessionSecret,
      minPasswordLength: 8,
    });
    expect(create.ok).toBe(true);
    if (!create.ok) return;

    const aliceLogin = (await login({
      request: post('http://localhost/api/auth/login', { accountId: create.value.id, password: 'bob-password' }),
    } as never)) as Response;
    const cookie = cookieOf(aliceLogin);
    const token = cookie.slice(cookie.indexOf('=') + 1);
    const request = new Request('http://localhost/api/auth/state', { headers: { cookie } });
    expect(authenticatedAccount(request)?.id).toBe(create.value.id);
    expect(token.startsWith('v2.')).toBe(true);

    const reset = (await accountsAction({
      request: post(`http://localhost/api/accounts/${create.value.id}/password`, { newPassword: 'new-bob-password' }, rootCookie),
      params: { accountId: create.value.id },
    } as never)) as Response;
    expect(reset.status).toBe(200);
    expect(authenticatedAccount(request)).toBeNull();

    const again = (await login({
      request: post('http://localhost/api/auth/login', { accountId: create.value.id, password: 'new-bob-password' }),
    } as never)) as Response;
    expect(again.status).toBe(200);
  });

  test('the owner can share a workspace with another account', async () => {
    const create = await createAccount({
      name: 'Carol',
      password: 'carol-password',
      sessionSecret: loadAuthConfig()!.sessionSecret,
      minPasswordLength: 8,
    });
    if (!create.ok) throw new Error(create.error);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-workspace-'));
    try {
      const registered = await registerWorkspaceFolder(await getDb(), {
        name: 'shared', projectPath: dir, ownerAccountId: 'root',
      });
      expect(registered.ok).toBe(true);
      if (!registered.ok) return;

      expect(await accessibleFolderRows(await getDb(), create.value.id)).toHaveLength(0);
      const shared = (await sharesAction({
        request: post(`http://localhost/api/folders/${registered.id}/shares`, { accountId: create.value.id }, rootCookie),
        params: { folderId: String(registered.id) },
      } as never)) as Response;
      expect(shared.status).toBe(200);
      expect(await accessibleFolderRows(await getDb(), create.value.id)).toHaveLength(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
