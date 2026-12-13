import type { UsageProviderSummary } from '@/shared/types';
import { ProviderCard } from '@/client/components/settings/categories/usage-settings/ProviderCard';
import { KenariCard } from '@/client/components/settings/categories/usage-settings/KenariCard';
import { DeepSeekCard } from '@/client/components/settings/categories/usage-settings/DeepSeekCard';
import { TokenHarborCard } from '@/client/components/settings/categories/usage-settings/TokenHarborCard';
import { TokenPortalCard } from '@/client/components/settings/categories/usage-settings/TokenPortalCard';
import { LimitsSection } from '@/client/components/settings/categories/usage-settings/LimitsSection';
import { AccountQuotaSections } from '@/client/components/settings/categories/usage-settings/AccountQuotaSections';
import { formatDateTime } from '@/client/components/settings/categories/usage-settings/format';
import { isAntigravityProviderSlug } from '@/shared/lib/models/provider/identity';

const DEEPSEEK_NOTE =
  'DeepSeek exposes no usage or quota API — only the prepaid balance (and the web console at platform.deepseek.com) is available.';

const TOKEN_HARBOR_NOTE =
  'Token Harbor reports percentages, never a dollar remainder. Request history and per-request cost are on its usage dashboard.';

/**
 * omp's Command Code usage adapter reads `/alpha/billing/credits` with an
 * `api_key` credential and skips an OAuth login (measured on omp 19.1.1: a
 * stored `oauth` credential puts the provider in `accountsWithoutUsage`, and
 * both `/alpha/*` and `/internal/usage` answer 401 to that token). So the empty
 * card is a credential-type fact, not a plan with no quota — and it needs the
 * fix, which the generic "invalid or expired credential" copy does not name.
 */
const COMMAND_CODE_EMPTY =
  'omp tracks Command Code, but its usage read needs an API key created in Studio — the signed-in OAuth credential cannot read its billing endpoint. Add an API key in Settings → Providers to see the 5-hour, weekly and credit windows.';

/** An OAuth login whose provider omp does not track at all. */
const OAUTH_LOGIN_EMPTY =
  'Signed in through omp. omp ships no usage adapter for this provider, so there are no quota windows to draw.';

/**
 * omp ships no Antigravity usage adapter in 19.5.x; Kabmo reads Antigravity
 * quota only from a local `agy` sign-in (OS keyring or `~/.gemini` token file).
 * An omp `/login antigravity-cli` therefore has an account but no quota source.
 */
const ANTIGRAVITY_OAUTH_EMPTY =
  'Signed in through omp. omp ships no Antigravity usage adapter, and Kabmo reads Antigravity quota only from a local Antigravity CLI sign-in (OS keyring or ~/.gemini token file). Run the CLI once to renew or create that sign-in.';

/** Credential provenance with omp logins named as logins, not `agent.db`. */
function credentialLabels(summary: UsageProviderSummary): string[] {
  const kinds = summary.credentialKinds ?? [];
  const labels = summary.credentialSources.map((source) => {
    if (source !== 'agent.db' || kinds.length === 0) return source;
    const oauth = kinds.includes('oauth');
    const key = kinds.includes('api-key');
    if (oauth && key) return 'omp login + API key';
    return oauth ? 'omp login' : 'omp API key';
  });
  return [...new Set(labels)];
}

interface ProviderDetailProps {
  summary: UsageProviderSummary;
}

/**
 * Renders one provider's card. kenari and DeepSeek carry richer reports (wallet
 * and Rupiah quota / prepaid balance), Token Harbor its Pass and free allowance;
 * every other provider renders the generic quota windows, which for a
 * pay-as-you-go vendor is its credit balance.
 */
export function ProviderDetail({ summary }: ProviderDetailProps) {
  const hasRichReport = Boolean(summary.kenari || summary.deepseek || summary.tokenHarbor || summary.tokenPortal);
  const note = summary.tokenHarbor ? TOKEN_HARBOR_NOTE : summary.deepseek ? DEEPSEEK_NOTE : undefined;
  // With saved accounts, an empty `limits` array means "omp reported none",
  // not "this provider has nothing to show" — the account sections carry it.
  const showProviderLimits = summary.limits.length > 0 || (!summary.error && !summary.accounts?.length);
  const oauthLogin = summary.credentialKinds?.includes('oauth') === true;
  const emptyReason = summary.id === 'commandcode' && summary.limitsUnavailable
    ? COMMAND_CODE_EMPTY
    : oauthLogin && !summary.tracked && summary.limits.length === 0
      ? isAntigravityProviderSlug(summary.id) ? ANTIGRAVITY_OAUTH_EMPTY : OAUTH_LOGIN_EMPTY
      : undefined;

  return (
    <ProviderCard
      providerName={summary.name}
      providerSlug={summary.id}
      iconUrl={summary.iconUrl}
      credentialSources={credentialLabels(summary)}
      error={summary.error}
      note={note}
    >
      {summary.kenari && <KenariCard report={summary.kenari} />}
      {summary.deepseek && <DeepSeekCard report={summary.deepseek} />}
      {summary.tokenHarbor && <TokenHarborCard report={summary.tokenHarbor} />}
      {summary.tokenPortal && <TokenPortalCard report={summary.tokenPortal} />}

      {/* The rich reports already render their own quota and usage tables, so
          the generic windows would only duplicate them. When the provider
          failed outright and reported no windows, the error line above already
          says so — a second "no quota source" note would contradict it. */}
      {!hasRichReport && showProviderLimits && (
        <LimitsSection
          providerId={summary.id}
          limits={summary.limits}
          tracked={summary.tracked}
          unavailable={summary.limitsUnavailable}
          {...(emptyReason ? { emptyReason } : {})}
          notes={summary.notes}
        />
      )}

      {summary.ompAccounts && summary.ompAccounts.length > 0 && (
        <div className="space-y-1 border-t border-ink/10 pt-3">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">
            {summary.ompAccounts.length === 1 ? 'omp account' : `omp accounts (${summary.ompAccounts.length})`}
          </span>
          <ul className="space-y-0.5 text-[10px] text-ink/60">
            {summary.ompAccounts.map((account, index) => (
              <li key={`${account.provider}:${account.email ?? account.accountId ?? index}`} className="flex items-baseline justify-between gap-2">
                <span className="truncate">
                  {account.email ?? account.accountId ?? account.orgName ?? account.orgId ?? 'OAuth account'}
                </span>
                <span className="shrink-0 text-ink/40">
                  {[
                    account.type === 'oauth' ? 'login' : account.type === 'api_key' ? 'API key' : '',
                    account.expires ? `expires ${formatDateTime(new Date(account.expires).toISOString())}` : '',
                  ].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summary.accounts && summary.accounts.length > 0 && (
        <AccountQuotaSections providerId={summary.id} accounts={summary.accounts} />
      )}
    </ProviderCard>
  );
}
