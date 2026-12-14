/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Fit a label into a measured width by eliding its middle.
 *
 * Both ends carry identity: the head groups sibling names while the tail keeps
 * the extension and distinguishing suffix. CSS `text-overflow: ellipsis` cuts
 * only the tail, which makes similar filenames indistinguishable.
 */

export const MIDDLE_ELLIPSIS = '…';

export interface MiddleEllipsisResult {
  text: string;
  truncated: boolean;
}

export function truncateMiddle(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): MiddleEllipsisResult {
  if (text.length === 0 || maxWidth <= 0) return { text, truncated: false };
  if (measure(text) <= maxWidth) return { text, truncated: false };

  const chars = Array.from(text);
  const ellipsisWidth = measure(MIDDLE_ELLIPSIS);
  if (ellipsisWidth > maxWidth) return { text: MIDDLE_ELLIPSIS, truncated: true };

  let low = 0;
  let high = chars.length - 1;
  let best = 0;
  while (low <= high) {
    const kept = low + Math.floor((high - low) / 2);
    const prefixCount = Math.floor(kept / 2);
    const suffixCount = kept - prefixCount;
    const candidate = fitAt(chars, prefixCount, suffixCount);
    if (measure(candidate) <= maxWidth) {
      best = kept;
      low = kept + 1;
    } else {
      high = kept - 1;
    }
  }

  const prefixCount = Math.floor(best / 2);
  const suffixCount = best - prefixCount;
  return { text: fitAt(chars, prefixCount, suffixCount), truncated: true };
}

function fitAt(chars: readonly string[], prefixCount: number, suffixCount: number): string {
  const prefix = chars.slice(0, prefixCount).join('');
  const suffix = chars.slice(chars.length - suffixCount).join('');
  return `${prefix}${MIDDLE_ELLIPSIS}${suffix}`;
}
