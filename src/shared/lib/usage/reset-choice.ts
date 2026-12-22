/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which saved reset to spend when one account holds resets that clear
 * different limits.
 *
 * omp 19.8.10 refuses a bare `<provider>/<credential id>` target for such an
 * account, so the user must pick a reset and the target must carry
 * `:<credit id>`. Grouping and expiry follow omp's own
 * `groupResetCreditsByClears` / `isSpendableResetCredit`.
 */

import type { UsageResetAccount, UsageResetCredit } from '@/shared/types';

/** Whether a banked credit is still unspent and unexpired at `nowMs`. */
export function isSpendableResetCredit(credit: UsageResetCredit, nowMs = Date.now()): boolean {
  if (credit.status === 'expired' || credit.status === 'redeemed' || credit.remainingCount === 0) return false;
  if (credit.expiresAt === undefined) return true;
  const expiryMs = Date.parse(credit.expiresAt);
  return !Number.isFinite(expiryMs) || expiryMs > nowMs;
}

/**
 * The spendable credits when they clear different limits, otherwise undefined.
 * A caller renders per-credit actions for the returned rows instead of the
 * account-level action.
 */
export function resetCreditChoice(account: UsageResetAccount, nowMs = Date.now()): UsageResetCredit[] | undefined {
  const credits = account.credits ?? [];
  const groups = new Map<string, UsageResetCredit[]>();
  for (const credit of credits) {
    if (!isSpendableResetCredit(credit, nowMs)) continue;
    const key = [...new Set(credit.clears ?? [])].sort().join(',');
    const group = groups.get(key);
    if (group) group.push(credit);
    else groups.set(key, [credit]);
  }
  if (groups.size <= 1) return undefined;
  const spendable = new Set([...groups.values()].flat());
  return credits.filter((credit) => spendable.has(credit));
}

/** Whether a per-credit spend button may call omp for this credit now. */
export function resetCreditUsable(account: UsageResetAccount, credit: UsageResetCredit, nowMs = Date.now()): boolean {
  if (account.error || (account.redeemableCount ?? 0) <= 0) return false;
  if (!isSpendableResetCredit(credit, nowMs)) return false;
  if (credit.usable === false) return false;
  if (credit.status !== undefined && credit.status !== 'available') return false;
  // Claude's listing chooses the one grant it may spend.
  return account.provider !== 'anthropic' || account.nextCreditId === undefined || credit.id === account.nextCreditId;
}

/** The exact target that spends one credit. */
export function resetCreditTarget(account: UsageResetAccount, credit: UsageResetCredit): string {
  return `${account.provider}/${account.credentialId}:${credit.id}`;
}
