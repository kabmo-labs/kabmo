/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The credential and account facts behind one Usage provider row.
 *
 * Kept apart from `usage.ts` so the quota contract stays readable: these are
 * the facts `omp usage --json` exposes about WHO is connected (an OAuth login,
 * an API key, an environment credential) but that the panel used to discard.
 */

/** How omp resolves a provider's credential. */
export type UsageCredentialKind = 'oauth' | 'api-key' | 'environment';

/**
 * One account behind a provider. `omp usage --json` merges several accounts
 * into one provider entry; this list keeps their identity beside the merged
 * windows. A record with no email/account/org identity is omitted — the
 * provider's own presence already states that much.
 */
export interface UsageAccountSummary {
  /** Provider slug, lowercased, exactly as omp reported it. */
  provider: string;
  /** omp's credential type (`oauth` for a subscription login). */
  type?: 'oauth' | 'api_key';
  email?: string;
  accountId?: string;
  orgId?: string;
  orgName?: string;
  /** Epoch ms of the login, when omp states it. */
  authorizedAt?: number;
  /** Epoch ms the credential expires, when omp states it. */
  expires?: number;
}
