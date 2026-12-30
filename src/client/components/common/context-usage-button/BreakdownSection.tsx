/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What fills the context window, per category, plus where automatic compaction
 * runs — the half of the popover the transcript cannot answer.
 *
 * Both numbers come from the live omp child (`useContextBreakdown`), so every
 * row is conditional on the read having answered: a session without a child
 * draws nothing here rather than a list of zeros, the same rule
 * `SessionStats` follows for timing an ACP chat never measured.
 *
 * Each row carries a share bar under the label. The shares are of the WINDOW,
 * not of the used tokens — `freeTokens` is what the bar's remainder is, so the
 * stack reads as the same picture as the ring: how full the window is and what
 * fills it. Categories omp reports with zero tokens are skipped.
 */

import type { CompactionBoundaries, ContextCategoryBreakdown } from '@kabmo-labs/kabmo-omp/rpc-protocol/constants';
import { formatCompactTokens } from '@kabmo-labs/kabmo-format/number';

const ROW = 'flex justify-between gap-2';
const LABEL = 'text-ink/50 flex-shrink-0';
const BAR = 'h-0.5 mt-0.5 rounded-full bg-ink/15 overflow-hidden';

interface BreakdownSectionProps {
  breakdown: ContextCategoryBreakdown | null;
  compaction: CompactionBoundaries | null;
  error: string | null;
}

export function BreakdownSection({ breakdown, compaction, error }: BreakdownSectionProps) {
  // The read failed for a reason other than "no child": say so. A refusal the
  // user cannot see reads as a session with nothing to break down.
  if (error) {
    return <div className="pt-2 mt-2 border-t border-ink/10 text-[11px] text-error font-sans">Context breakdown unavailable: {error}</div>;
  }
  if (!breakdown) return null;

  const window = breakdown.contextWindow > 0 ? breakdown.contextWindow : 1;
  const rows = breakdown.categories.filter((category) => category.tokens > 0);
  const threshold = compaction?.thresholdPercent;
  return (
    <div className="pt-2 mt-2 border-t border-ink/10 space-y-1.5">
      {threshold !== undefined && (
        <div className={ROW}>
          <span className={LABEL}>Auto-compact:</span>
          <span>at {Math.round(threshold)}% of the window</span>
        </div>
      )}
      <div className="flex justify-between gap-2">
        <span className={LABEL}>Free:</span>
        <span>{formatCompactTokens(breakdown.freeTokens) ?? '0'} (after the compaction buffer)</span>
      </div>
      {rows.map((category) => {
        const share = Math.min(100, Math.max(0, (category.tokens / window) * 100));
        return (
          <div key={category.id}>
            <div className={ROW}>
              <span className={LABEL}>{category.label}:</span>
              <span>{formatCompactTokens(category.tokens) ?? '0'}</span>
            </div>
            <div className={BAR} aria-hidden="true">
              <div className="h-full bg-ink/40 rounded-full" style={{ width: `${share}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
