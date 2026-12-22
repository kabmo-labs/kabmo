/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The quota-window shapes shared by every Usage surface. Split from
 * `usage.ts` so the provider/account contract stays readable; `usage.ts`
 * re-exports them, so `@kabmo-labs/kabmo-settings/contracts/usage` keeps
 * answering the same names.
 */

/**
 * Unit of a provider-reported quota amount (mirrors omp's `UsageUnit`, plus
 * `idr` for the Rupiah wallets Kabmo reads itself — an IDR amount formatted as
 * USD would misstate the balance by four orders of magnitude).
 */
export type UsageUnit = 'percent' | 'tokens' | 'requests' | 'credits' | 'usd' | 'idr' | 'kwh' | 'minutes' | 'bytes' | 'unknown';

/** Coarse state of one quota window. */
export type UsageWindowStatus = 'ok' | 'warning' | 'exhausted' | 'unknown';

/** One model's share of a shared account allowance (omp 19.6.0's Google AI Ultra). */
export interface UsageModelShare {
  modelId: string;
  /** 0..100, as the provider reports it. */
  usedPercentage: number;
}

/**
 * One quota window reported by a provider's own usage endpoint, flattened from
 * omp's `UsageLimit` (`omp usage --json`). Every amount is optional: providers
 * populate different subsets (`used`/`limit`, `usedFraction`, or
 * `remainingFraction`), and `usedFraction` is pre-resolved here with omp's own
 * precedence so the UI never has to re-derive it.
 */
export interface UsageLimitWindow {
  id: string;
  label: string;
  /** Compact window label from omp, e.g. "5h" or "7d". */
  windowLabel?: string;
  /** Model/account scope when the provider reports per-model windows. */
  modelId?: string;
  accountId?: string;
  used?: number;
  limit?: number;
  remaining?: number;
  /** Fraction used, 0..1; values above 1 mean overage. */
  usedFraction?: number;
  unit: UsageUnit;
  status: UsageWindowStatus;
  /** Epoch ms when the window rolls over. */
  resetsAt?: number;
  notes?: string[];
  /** Informational split of a shared allowance; never part of the quota decision. */
  modelUsages?: UsageModelShare[];
}
