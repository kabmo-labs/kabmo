/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The trailing rail of a `modern` session row: the age in the `＋` column, the
 * actions trigger in the `⋯` column.
 *
 * The two are laid out side by side exactly like the workspace header's action
 * cluster (`WorkspaceHeader`): a 22px (28px on touch) age column, the 2px
 * cluster gap, then the 22px (28px on touch) trigger box ending on the list's
 * content edge. The row therefore reads as the last line of its folder: the
 * age's right edge lands on the `＋` button's right edge (measured at
 * x=363 for a 400px panel, against the button's 363), and the dots land under
 * the header's `⋯` (365..387). Before this, the age was right-aligned inside
 * the trigger's own box and ended at x=383 — 20px past the plus it answers to.
 *
 * The trigger is always in the DOM and always hit-testable: only its OPACITY
 * moves, so a keyboard user reaches it with Tab, a browser spec clicks it by
 * role and name, and nothing becomes unreachable when the pointer is elsewhere.
 * On a touch row there is no hover to reveal anything, so both are drawn.
 *
 * The trigger's BOX is narrower than the action row's sort control (28px, 36px
 * on touch), so the row's right inset is 3px (4px on touch) — half the
 * difference, centring the `⋯` on the sort glyph. The list's content edge is
 * the action row's (`.session-list-gutter` in `tailwind.css`), so no
 * scrollbar-width correction belongs here.
 */

import type { TargetedMouseEvent } from 'preact';
import { MoreHorizontal } from 'lucide-preact';
import { SessionTimeCell } from '@/client/components/common/session-row/TimeCell';

export interface TrailingSlotProps {
  timeAgo?: string | null;
  /** Full timestamp shown as the age's hover tooltip. */
  timeTitle?: string | null;
  /** Epoch ms the row's live run started; replaces the age with a clock. */
  runStartedAt?: number;
  /** Null when the row has nothing to offer a menu. */
  onOpenMenu?: (event: TargetedMouseEvent<HTMLElement>) => void;
  menuOpen?: boolean;
  touch?: boolean;
}

export function TrailingSlot({
  timeAgo,
  timeTitle,
  runStartedAt,
  onOpenMenu,
  menuOpen = false,
  touch = false,
}: TrailingSlotProps) {
  // One cell, two readings of the same question: while the run is live the
  // slot counts, and it hands itself back to the row's age when the run ends.
  const timeNode = (className: string) => (
    <SessionTimeCell
      timeAgo={timeAgo}
      timeTitle={timeTitle}
      runStartedAt={runStartedAt}
      className={className}
    />
  );

  if (!onOpenMenu) {
    return timeNode('ml-2 shrink-0 font-mono text-[10px]');
  }

  const trigger = (
    <button
      type="button"
      onClick={onOpenMenu}
      title="Session actions"
      aria-label="Session actions"
      aria-haspopup="menu"
      aria-expanded={menuOpen}
      className={`shrink-0 rounded text-ink/40 hover:bg-ink/10 hover:text-ink cursor-pointer ${
        touch ? 'p-1.5' : '-my-1 p-1'
      } ${
        touch ? '' : 'opacity-0 transition-opacity group-hover/item:opacity-100 group-focus-within/item:opacity-100 focus-visible:opacity-100'
      }`}
    >
      <MoreHorizontal size={touch ? 16 : 14} />
    </button>
  );

  // Both densities answer the folder header's `＋ · ⋯` pair with the same two
  // columns: an age cell that grows LEFTWARD from the plus button's right edge,
  // then the 2px cluster gap, then the trigger box under the header's `⋯`.
  // The age is right-aligned rather than clipped, because a live clock reads
  // `1m 23s` (43px measured at 10px mono) and must not push the `⋯` off its
  // column. `-my-1` on the desktop trigger keeps its 22px hit area out of the
  // row's 30px height.
  return (
    <span className={`flex shrink-0 items-center gap-0.5 ${touch ? 'ml-0.5' : 'ml-2 h-4'}`}>
      {timeNode(
        touch
          ? 'min-w-7 whitespace-nowrap text-right font-mono text-[10px]'
          : 'min-w-[22px] whitespace-nowrap text-right font-mono text-[10px] leading-none transition-opacity group-hover/item:opacity-0 group-focus-within/item:opacity-0',
      )}
      {trigger}
    </span>
  );
}
