import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readLocalAntigravityCredential, usableAccessToken } from '@/server/lib/usage/antigravity';

/**
 * The reader does not refresh: an expired token must become "open Antigravity
 * once" instead of a request Google refuses, and a live one must still be used.
 */
describe('usableAccessToken', () => {
  test('uses a token whose stored lifetime has not run out', () => {
    expect(usableAccessToken({ accessToken: 'live', expiresAt: Date.now() + 60_000 })).toBe('live');
  });

  test('refuses an expired token rather than send it to Google', () => {
    expect(usableAccessToken({ accessToken: 'stale', expiresAt: Date.now() - 1 })).toBeNull();
  });

  test('uses a token whose store states no expiry', () => {
    expect(usableAccessToken({ accessToken: 'no-expiry' })).toBe('no-expiry');
  });
});

const homes: string[] = [];

afterAll(() => {
  for (const home of homes.splice(0)) fs.rmSync(home, { recursive: true, force: true });
});

describe('readLocalAntigravityCredential per saved home', () => {
  test('reads the token agy writes under the account HOME', async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'kabmo-agy-home-'));
    homes.push(home);
    const dir = path.join(home, '.gemini', 'antigravity-cli');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'antigravity-oauth-token'),
      JSON.stringify({ token: { access_token: 'saved-account-token' }, auth_method: 'consumer' }),
    );
    expect(await readLocalAntigravityCredential(home)).toEqual({ accessToken: 'saved-account-token' });
  });
});
