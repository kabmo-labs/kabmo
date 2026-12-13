/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/** One saved account's quota read: windows, or the sentence that explains none. */
import type { UsageLimitWindow } from '@/shared/types';

export interface AccountQuotaResult {
  limits: UsageLimitWindow[];
  error?: string;
}
