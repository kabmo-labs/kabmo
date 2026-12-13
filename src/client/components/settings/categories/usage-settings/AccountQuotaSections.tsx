/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Per-account quota sections inside one provider card.
 *
 * A provider can carry several CLI logins; the selected one is only the launch
 * default. Each section names its own account so an idle login's windows are
 * never mistaken for the active one's, and an account-level failure stays on
 * that account instead of painting the provider row.
 */

import type { UsageAccountReading } from '@/shared/types';
import { LimitsSection } from '@/client/components/settings/categories/usage-settings/LimitsSection';

function accountState(account: UsageAccountReading): string {
  if (!account.signedIn) return 'Sign-in needed';
  if (account.authKind === 'api-key') return 'API key';
  if (account.error) return 'Error';
  return 'OAuth';
}

export function AccountQuotaSections({
  providerId,
  accounts,
}: {
  providerId: string;
  accounts: UsageAccountReading[];
}) {
  return (
    <div className="space-y-3 border-t border-ink/10 pt-3">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-ink/45">
        Saved accounts
      </span>
      {accounts.map((account) => (
        <section key={account.id} className="space-y-2" aria-label={`${account.label} quota`}>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[11px] font-semibold text-ink">{account.label}</span>
            {account.email && account.email !== account.label && (
              <span className="text-[10px] text-ink/50 truncate">{account.email}</span>
            )}
            <span className="ml-auto flex items-center gap-1.5">
              {account.active && (
                <span className="rounded bg-ink/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-ink/70">
                  Active
                </span>
              )}
              <span className="font-mono text-[9px] uppercase text-ink/45">{accountState(account)}</span>
            </span>
          </div>

          {account.error ? (
            <p className="text-[10px] leading-relaxed text-error-text">{account.error}</p>
          ) : account.limits.length > 0 ? (
            <LimitsSection
              providerId={providerId}
              limits={account.limits}
              tracked
            />
          ) : (
            <p className="text-[10px] leading-relaxed text-ink/50">
              {account.signedIn
                ? 'This account reported no quota windows.'
                : account.detail ?? 'This account is not signed in yet.'}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
