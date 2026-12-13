/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Every saved CLI account's own quota, grouped by the provider it belongs to.
 *
 * This is the piece the Usage panel never had: `omp usage --json` only knows
 * credentials omp itself can resolve, while a Kabmo saved account is a separate
 * `CODEX_HOME` / `CLAUDE_CONFIG_DIR` / `HOME` under `<data>/harness-accounts`.
 * Both the SELECTED account and the idle ones are read — selection is a launch
 * preference, not a statement that the other logins have no quota.
 *
 * One cache entry per account: the manual Refresh (`force`) is the only way to
 * bypass it, and an account write invalidates the whole map.
 */

import { listHarnessAccounts } from '@kabmo-labs/kabmo-harness/account-store';
import { buildLocalAntigravityReport } from '@/server/lib/usage/antigravity';
import { readClaudeAccountQuota } from '@/server/lib/usage/accounts/claude-quota.server';
import { readCodexAccountQuota } from '@/server/lib/usage/accounts/codex-quota.server';
import type { AccountQuotaResult } from '@/server/lib/usage/accounts/types';
import type { UsageAccountReading } from '@/shared/types';

const CACHE_TTL_MS = 60_000;

/** The provider row each account harness belongs to in the Usage panel. */
export const ACCOUNT_PROVIDER: Readonly<Record<string, string>> = {
  codex: 'openai-codex',
  claude: 'anthropic',
  antigravity: 'google-antigravity',
};

interface CacheEntry {
  at: number;
  result: AccountQuotaResult;
}

const cache = new Map<string, CacheEntry>();

/** Drop every account reading after a create/select/remove/verify write. */
export function invalidateHarnessAccountUsageCache(): void {
  cache.clear();
}

async function readQuota(
  harness: string,
  home: string,
  authKind: string,
): Promise<AccountQuotaResult> {
  if (harness === 'claude') return readClaudeAccountQuota(home, { authKind });
  if (harness === 'codex') return readCodexAccountQuota(home, { authKind });
  const report = await buildLocalAntigravityReport({ home });
  if (!report) {
    return { limits: [], error: 'No Antigravity login in this account home yet. Run its sign-in command.' };
  }
  return {
    limits: report.windows,
    ...(report.error ? { error: report.error } : {}),
  };
}

/**
 * Read every saved account's quota. Failures stay on the account they came
 * from; one expired login never replaces another account's windows.
 */
export async function buildHarnessAccountUsage(
  options: { force?: boolean } = {},
): Promise<Map<string, UsageAccountReading[]>> {
  const state = await listHarnessAccounts();
  const byProvider = new Map<string, UsageAccountReading[]>();
  const now = Date.now();

  for (const account of state.accounts) {
    const provider = ACCOUNT_PROVIDER[account.harness];
    if (!provider) continue;
    const active = state.selected[account.harness] === account.id;
    const base = {
      id: account.id,
      harness: account.harness,
      label: account.label,
      ...(account.identity.email ? { email: account.identity.email } : {}),
      active,
      signedIn: account.signedIn,
      authKind: account.authKind,
      ...(account.detail ? { detail: account.detail } : {}),
    } satisfies Omit<UsageAccountReading, 'limits' | 'error'>;

    if (!account.signedIn) {
      const readings = byProvider.get(provider) ?? [];
      readings.push({ ...base, limits: [] });
      byProvider.set(provider, readings);
      continue;
    }

    const cached = cache.get(account.id);
    let result: AccountQuotaResult;
    if (!options.force && cached && now - cached.at < CACHE_TTL_MS) {
      result = cached.result;
    } else {
      result = await readQuota(account.harness, account.homePath, account.authKind);
      cache.set(account.id, { at: now, result });
    }
    const readings = byProvider.get(provider) ?? [];
    readings.push({
      ...base,
      limits: result.limits,
      ...(result.error ? { error: result.error } : {}),
    });
    byProvider.set(provider, readings);
  }

  for (const readings of byProvider.values()) {
    readings.sort((a, b) => (a.active === b.active ? a.label.localeCompare(b.label) : a.active ? -1 : 1));
  }
  return byProvider;
}
