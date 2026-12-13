import type { UsageLimitWindow, UsageProviderSummary, UsageReport } from '@/shared/types';
import {
  formatAmount,
  formatCurrency,
} from '@/client/components/settings/categories/usage-settings/format';

/**
 * Providers surfaced in the Settings → Usage sidebar and the Usage right panel.
 * The id is the provider slug, so the set is open-ended: any provider omp can
 * authenticate shows up here without a code change.
 */
export type UsageProviderId = string;

export interface ProviderEntry {
  id: UsageProviderId;
  name: string;
  /** The provider's fetched web icon, when the server has one. */
  iconUrl?: string;
  /** Provider-side failure, already human-readable. */
  error?: string;
  /** Short status line under the name. */
  hint: string;
  /** Provider-reported quota windows; empty when it exposes no usage endpoint. */
  limits: UsageLimitWindow[];
  /** Whether omp ships a usage adapter for this provider. */
  tracked: boolean;
  /** omp tracks this provider but its endpoint produced nothing. */
  limitsUnavailable?: boolean;
  summary: UsageProviderSummary;
}

/** Compact one-line summary of the most-used quota window. */
function limitHint(limits: UsageLimitWindow[]): string | undefined {
  const used = limits.filter((limit) => limit.usedFraction !== undefined);
  if (used.length === 0) {
    // A credit balance has no limit to take a fraction of; the remaining
    // amount IS the whole story — in the currency the window names, because an
    // IDR wallet formatted as USD understates it by four orders of magnitude.
    const credit = limits.find(
      (limit) => (limit.unit === 'usd' || limit.unit === 'idr') && limit.remaining !== undefined,
    );
    if (credit) {
      return `${formatCurrency(credit.remaining ?? 0, credit.unit === 'idr' ? 'IDR' : 'USD')} left`;
    }
    return limits[0]?.label;
  }
  const binding = used.reduce((worst, limit) =>
    (limit.usedFraction ?? 0) > (worst.usedFraction ?? 0) ? limit : worst,
  );
  const percent = Math.round((binding.usedFraction ?? 0) * 100);
  return binding.windowLabel ? `${percent}% · ${binding.windowLabel}` : `${percent}% used`;
}

/**
 * Whether the Usage panel has anything to draw for this provider: native quota
 * windows, or a rich report that came back with data (kenari wallet/quota/
 * usage, DeepSeek or Token Portal balance, Token Harbor allowance).
 *
 * The rich objects count only by their payload. A report carrying just an
 * `error` (the server returns `{ error }` when the upstream call failed) is a
 * failure, never usage.
 *
 * A provider whose read FAILED is kept whatever else it has: the error is the
 * card's content, and dropping it would hide the one row that explains why a
 * configured provider is silent. A signed-in OAuth login is kept for the same
 * reason: the login is a connection fact even when omp ships no adapter for it.
 * Everything else with no data — an idle API-key gateway, or an adapter that
 * returned nothing — is what the panel's "nothing to report" filter removes.
 */
export function hasUsageToShow(summary: UsageProviderSummary): boolean {
  if (summary.error) return true;
  if (summary.accounts?.length || summary.ompAccounts?.length) return true;
  if (summary.limits.length > 0) return true;
  // A signed-in OAuth login is a connection fact, not an empty card: omp may
  // ship no quota adapter for it, and the card names the login instead.
  if (summary.credentialKinds?.includes('oauth')) return true;
  return Boolean(
    summary.kenari?.balance
    || summary.kenari?.usage
    || summary.kenari?.quota
    || summary.deepseek?.balance
    || summary.tokenHarbor?.allowance
    || summary.tokenPortal?.balance,
  );
}

/** Derives the provider list (status + hint) from a usage report. */
export function buildProviders(report: UsageReport): ProviderEntry[] {
  return report.providers.map((summary) => ({
    id: summary.id,
    name: summary.name,
    ...(summary.iconUrl ? { iconUrl: summary.iconUrl } : {}),
    error: summary.error,
    hint: providerHint(summary),
    limits: summary.limits,
    tracked: summary.tracked,
    limitsUnavailable: summary.limitsUnavailable,
    summary,
  }));
}

function providerHint(summary: UsageProviderSummary): string {
  const plan = summary.kenari?.quota?.planName;
  if (plan) return plan;
  const wallet = summary.tokenPortal?.balance;
  if (wallet) return formatCurrency(wallet.balance, wallet.currency);
  const balance = summary.deepseek?.balance?.entries[0];
  if (balance) return `${balance.currency} ${formatAmount(balance.totalBalance)}`;
  const harbor = summary.tokenHarbor?.allowance;
  if (harbor) {
    // The Pass percentage is the one that decides whether covered calls keep
    // working, so it is the number the row carries; a window that never started
    // must not read "0%".
    if (!harbor.activated) return `${harbor.planName ?? 'Free'} · not started`;
    if (harbor.onPlan) return `${harbor.planName ?? 'Pass'} · ${harbor.planUsedPct ?? 0}% · 7d`;
    return `${harbor.usedPct ?? 0}% free · 7d`;
  }
  // "No quota reported" would read as a provider with no quota at all; this
  // account HAS quota, and the missing piece is the credential type.
  if (summary.id === 'commandcode' && summary.limitsUnavailable) return 'API key needed';
  const account = summary.accounts?.find((entry) => entry.active)
    ?? summary.accounts?.find((entry) => entry.limits.length > 0)
    ?? summary.accounts?.[0];
  if (account) {
    if (account.error) return 'Error';
    if (!account.signedIn) return 'Not signed in';
    return limitHint(account.limits) ?? 'No quota reported';
  }
  const quota = limitHint(summary.limits);
  if (quota) return quota;
  if (summary.credentialKinds?.includes('oauth')) {
    const ompAccount = summary.ompAccounts?.find((entry) => entry.email) ?? summary.ompAccounts?.[0];
    if (ompAccount?.email) return ompAccount.email;
    if (ompAccount?.accountId) return `Signed in · ${ompAccount.accountId}`;
    return 'Signed in · no quota API';
  }
  return 'No quota reported';
}

/** Human-readable connection state for a provider entry. */
export function statusLabel(provider: ProviderEntry): string {
  const accountFailed = provider.summary.accounts?.some((account) => account.error);
  if (provider.error || accountFailed) return 'Error';
  // A login with no omp adapter is signed in, not merely "connected": the
  // distinction is the whole reason the row survives the empty-provider filter.
  if (provider.summary.credentialKinds?.includes('oauth')
    && provider.limits.length === 0
    && !provider.limitsUnavailable
    && !provider.summary.accounts?.length) {
    return 'Signed in';
  }
  return 'Connected';
}
