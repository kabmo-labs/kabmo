/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The `modern` sidebar's reveal / collapse row, below a workspace's sessions.
 *
 * Split out of `WorkspaceSection.tsx` so that file stays under the repo's
 * per-file ceiling, the same way `mobile-session-sidebar/RevealRow.tsx` was
 * split out of `Item.tsx`. The window itself is the folder hook's
 * (`useShowMore`), so this file owns only the markup.
 *
 * Reveal and collapse are two controls, not one toggle: the list is truncated
 * for height, so after a partial reveal the user needs to keep going AND to
 * start over, which is what two controls say and one alternating control
 * cannot.
 *
 * The chevron takes the HARNESS MARK's column, not the label's: it sits in the
 * same 12px box (13px on touch) as the glyph every session row draws, and the
 * label starts on the title column. The row markup uses the row's own numbers
 * (`sessionRowBranchStyle`) so moving the harness mark cannot leave this
 * chevron behind.
 */

import { ChevronDown, ChevronUp } from 'lucide-preact';
import { sessionRowBranchStyle } from '@/client/components/common/session-row';

interface Props {
  hiddenCount: number;
  canShowLess: boolean;
  onShowMore: () => void;
  onShowLess: () => void;
  /** Phone drawer: the row's leading slot and mark are one step larger. */
  touch?: boolean;
}

export function WorkspaceRevealRow({
  hiddenCount,
  canShowLess,
  onShowMore,
  onShowLess,
  touch = false,
}: Props) {
  if (hiddenCount <= 0 && !canShowLess) return null;

  const { slotWidth, markGap, glyph } = sessionRowBranchStyle(touch);

  return (
    <div className="flex items-center gap-1">
      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={onShowMore}
          className="flex min-w-0 items-center rounded-md px-1 py-1 text-[11px] text-ink/45 transition-colors cursor-pointer hover:bg-ink/[0.04] hover:text-ink/80"
        >
          {/* The row's leading geometry: inset (the button's own `px-1`), the
              status slot, then its 8px gap — so the mark below lands exactly
              where a row's harness mark does. */}
          <span aria-hidden="true" className="shrink-0" style={{ width: `${slotWidth}px` }} />
          <span aria-hidden="true" className="shrink-0" style={{ width: `${markGap}px` }} />
          <span
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center"
            style={{ width: `${glyph}px`, height: `${glyph}px` }}
          >
            <ChevronDown size={glyph} />
          </span>
          {/* The harness wrapper's own `mr-1.5`, so the label starts on the
              title column instead of stopping short of it. */}
          <span className="w-1.5 shrink-0" />
          <span className="truncate">{hiddenCount} more</span>
        </button>
      )}
      {canShowLess && (
        <button
          type="button"
          onClick={onShowLess}
          className="ml-auto shrink-0 rounded-md px-1 py-1 text-[11px] text-ink/45 transition-colors cursor-pointer hover:bg-ink/[0.04] hover:text-ink/80"
        >
          <ChevronUp size={11} className="mr-1 inline align-[-2px]" />
          Less
        </button>
      )}
    </div>
  );
}
