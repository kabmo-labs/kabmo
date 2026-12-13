/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';

import {
  claudeKeychainService,
  claudeUsageWindows,
  parseClaudeCredential,
} from '@/server/lib/usage/accounts/claude-quota.server';

const HOUR = 1_760_000_000_000;

describe('Claude account quota', () => {
  test('the Keychain service is scoped to the config directory', () => {
    // Claude Code hashes CLAUDE_CONFIG_DIR; the unscoped item belongs to a
    // different login and must never be used for a saved account.
    const first = claudeKeychainService('/Users/dev/.kabmo/harness-accounts/a');
    const second = claudeKeychainService('/Users/dev/.kabmo/harness-accounts/b');
    expect(first).toMatch(/^Claude Code-credentials-[a-f0-9]{8}$/);
    expect(first).not.toBe(second);
  });

  test('reads the OAuth block and normalises second-based expiry', () => {
    expect(parseClaudeCredential({
      claudeAiOauth: { accessToken: ' a ', expiresAt: 1_700_000_000 },
    })).toEqual({ accessToken: 'a', expiresAt: 1_700_000_000_000 });
    expect(parseClaudeCredential({ claudeAiOauth: { accessToken: 'a', expiresAt: 1_700_000_000_000 } }))
      .toEqual({ accessToken: 'a', expiresAt: 1_700_000_000_000 });
  });

  test('an API-key file has no subscription credential', () => {
    expect(parseClaudeCredential({ apiKey: 'sk-ant-api' })).toBeNull();
    expect(parseClaudeCredential(null)).toBeNull();
  });

  test('maps every reported bucket and ignores null plans', () => {
    const windows = claudeUsageWindows({
      five_hour: { utilization: 6, resets_at: new Date(HOUR).toISOString() },
      seven_day: { utilization: 35, resets_at: new Date(HOUR).toISOString() },
      seven_day_opus: null,
      seven_day_sonnet: { utilization: 21, resets_at: new Date(HOUR).toISOString() },
      extra_usage: {
        is_enabled: true,
        monthly_limit: 100,
        used_credits: 12.5,
        utilization: 12.5,
      },
    });
    expect(windows.map((window) => window.id)).toEqual([
      'anthropic:five_hour',
      'anthropic:seven_day',
      'anthropic:seven_day_sonnet',
      'anthropic:extra',
    ]);
    expect(windows[0]?.usedFraction).toBeCloseTo(0.06, 6);
    expect(windows[0]?.resetsAt).toBe(HOUR);
    expect(windows[3]).toMatchObject({ unit: 'usd', used: 12.5, limit: 100, remaining: 87.5 });
  });

  test('a utilization over 100 is exhausted, not clamped', () => {
    const [window] = claudeUsageWindows({ five_hour: { utilization: 140 } });
    expect(window?.usedFraction).toBe(1.4);
    expect(window?.status).toBe('exhausted');
  });
});
