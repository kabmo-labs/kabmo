/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Fold saved-account readings onto their provider row, creating the row when
 * omp has no credential for it. A saved account IS a credential Kabmo owns, so
 * its presence is enough for the card to exist even when `tracked` is false
 * (omp ships no adapter for that login).
 */

import { isAntigravityProviderSlug } from '@/shared/lib/models/provider/identity';
import { canonicalProviderSlug, providerDisplayName } from '@/shared/lib/models/provider/label';
import type { UsageAccountReading, UsageProviderSummary } from '@/shared/types';

export function attachAccountUsage(
  summaries: UsageProviderSummary[],
  usage: Map<string, UsageAccountReading[]>,
  names: Record<string, string>,
  iconUrls: Map<string, string>,
): void {
  for (const [rawSlug, readings] of usage) {
    const slug = canonicalProviderSlug(rawSlug);
    let summary = summaries.find((row) => row.id === slug)
      ?? (slug === 'google-antigravity'
        ? summaries.find((row) => isAntigravityProviderSlug(row.id))
        : undefined);
    if (!summary) {
      const iconUrl = iconUrls.get(slug);
      summary = {
        id: slug,
        name: names[slug] ?? providerDisplayName(slug),
        ...(iconUrl ? { iconUrl } : {}),
        credentialSources: ['saved account'],
        tracked: false,
        limits: [],
        accounts: readings,
      };
      summaries.push(summary);
      continue;
    }
    summary.accounts = readings;
    if (!summary.credentialSources.includes('saved account')) {
      summary.credentialSources = [...summary.credentialSources, 'saved account'];
    }
  }
}
