/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * How an omp OAuth login reads in the Usage list.
 *
 * omp can hold a subscription login (`credential_type = oauth`) for a provider
 * it ships no usage adapter for — Antigravity CLI is the measured case. The row
 * must then name the account instead of claiming "no quota reported", and the
 * status must say signed in rather than merely connected.
 */

import { describe, expect, test } from 'bun:test';
import {
  buildProviders,
  statusLabel,
  type ProviderEntry,
} from '@/client/components/settings/categories/usage-settings/providers';
import type { UsageProviderSummary } from '@/shared/types';

const summary = (overrides: Partial<UsageProviderSummary> = {}): UsageProviderSummary =>
  ({ id: 'p', name: 'P', credentialSources: [], tracked: true, limits: [], ...overrides }) as UsageProviderSummary;

describe('omp OAuth login hints', () => {
  test('an OAuth login with no quota names the account, not "no quota"', () => {
    const entry = buildProviders({
      isMock: false,
      generatedAt: '',
      providers: [summary({
        id: 'antigravity-cli',
        name: 'Antigravity CLI',
        credentialKinds: ['oauth'],
        ompAccounts: [{ provider: 'antigravity-cli', type: 'oauth', email: 'dev@example.com' }],
      })],
    })[0];
    expect(entry?.hint).toBe('dev@example.com');
  });

  test('an OAuth login without an email says it is signed in', () => {
    const entry = buildProviders({
      isMock: false,
      generatedAt: '',
      providers: [summary({ id: 'anthropic', credentialKinds: ['oauth'] })],
    })[0];
    expect(entry?.hint).toBe('Signed in · no quota API');
  });

  test('statusLabel distinguishes a login from a merely connected key', () => {
    const login = buildProviders({
      isMock: false,
      generatedAt: '',
      providers: [summary({ id: 'antigravity-cli', credentialKinds: ['oauth'] })],
    })[0] as ProviderEntry;
    expect(statusLabel(login)).toBe('Signed in');

    const key = buildProviders({
      isMock: false,
      generatedAt: '',
      providers: [summary({ id: 'gateway', credentialKinds: ['api-key'] })],
    })[0] as ProviderEntry;
    expect(statusLabel(key)).toBe('Connected');
  });
});
