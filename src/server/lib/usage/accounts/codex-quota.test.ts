/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';

import {
  codexUsageWindows,
  parseCodexCredential,
} from '@/server/lib/usage/accounts/codex-quota.server';

function jwt(claims: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${part({ alg: 'none' })}.${part(claims)}.sig`;
}

describe('Codex account quota', () => {
  test('reads the nested OAuth token and account id', () => {
    expect(parseCodexCredential({
      tokens: { access_token: 'at', account_id: 'acct-1', id_token: 'x' },
    })).toEqual({ accessToken: 'at', accountId: 'acct-1' });
  });

  test('falls back to the JWT account claim', () => {
    expect(parseCodexCredential({
      tokens: {
        access_token: 'at',
        id_token: jwt({ 'https://api.openai.com/auth': { chatgpt_account_id: 'acct-2' } }),
      },
    })).toEqual({ accessToken: 'at', accountId: 'acct-2' });
  });

  test('an API-key-only auth file has no OAuth credential', () => {
    expect(parseCodexCredential({ OPENAI_API_KEY: 'sk-1' })).toBeNull();
    expect(parseCodexCredential(null)).toBeNull();
  });

  test('derives 5h/weekly from the window seconds, not the slot name', () => {
    const windows = codexUsageWindows({
      rate_limit: {
        allowed: true,
        primary_window: { used_percent: 9, limit_window_seconds: 18_000, reset_at: 1_700_000_000 },
        // A Team plan can put the weekly window in the primary slot and leave
        // the secondary null; the label must still follow the duration.
        secondary_window: { used_percent: 55, limit_window_seconds: 604_800, reset_at: 1_700_000_000 },
      },
    });
    expect(windows.map((window) => window.windowLabel)).toEqual(['5h', '7d']);
    expect(windows[0]?.usedFraction).toBeCloseTo(0.09, 6);
    expect(windows[0]?.resetsAt).toBe(1_700_000_000_000);
  });

  test('keeps additional model limits and a credit balance', () => {
    const windows = codexUsageWindows({
      rate_limit: null,
      additional_rate_limits: [{
        id: 'codex-spark',
        title: 'Codex Spark 5-hour',
        primary_window: { used_percent: 12, limit_window_seconds: 18_000 },
      }],
      credits: { has_credits: true, balance: '$4.20' },
    });
    expect(windows.map((window) => window.id)).toEqual([
      'openai-codex:codex-spark:primary:5h',
      'openai-codex:credits',
    ]);
    expect(windows[0]?.label).toBe('Codex Spark 5-hour');
    expect(windows[1]).toMatchObject({ unit: 'usd', remaining: 4.2 });
  });

  test('a blocked account is exhausted even at 0% used', () => {
    const [window] = codexUsageWindows({
      rate_limit: {
        allowed: false,
        primary_window: { used_percent: 0, limit_window_seconds: 18_000 },
      },
    });
    expect(window?.status).toBe('exhausted');
    expect(window?.notes).toEqual(['This account is blocked by the provider.']);
  });
});
