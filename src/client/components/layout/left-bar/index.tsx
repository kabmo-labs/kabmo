/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left column's bar above the dock: the sidebar toggle and, while the panel
 * is open, the app name.
 *
 * The toggle is a RAIL ROW, not a 28px header control: it is the first item in
 * the same 44px column the dock's marks sit in, with the same 40px ROW the
 * dock's rows occupy (a 36px mark + its 4px gap) and the same hover — a
 * full-width `bg-ink/5` that fades an idle mark to ink. That
 * is what makes it read as part of the dock and keeps its centre on the rail's
 * axis instead of floating at the far end of a wide bar.
 *
 * Collapsed, this bar is only the rail's width, so the app name moves to the
 * left of the session title (`SessionTitleBar`) and the toggle is the whole bar.
 * Under a native shell whose own window controls sit over the page's left edge
 * the rail is NARROWER than those controls, so the toggle moves to that title
 * row (`railToggleBelongsToTitle`) and this bar becomes an empty slot: a card
 * or a button under the close/minimise/maximise buttons is unclickable.
 */

import { useEffect, useRef } from 'preact/hooks';
import { PanelLeft } from 'lucide-preact';
import { BrandWordmark } from '@/client/components/common/brand-wordmark';
import { StreamStatusDot } from '@/client/components/common/StreamStatusDot';
import type { AgentStreamStatus } from '@/shared/lib/chat/omp/status';
import { withChord } from '@/client/lib/ui/with-chord';
import { dragRegionProps, railToggleBelongsToTitle, reportTitlebarSlot } from '@/client/lib/desktop/titlebar';
import { BarSlot } from '@/client/components/layout/desktop-layout/BarSlot';
import { useChromeStyle } from '@/client/hooks/ui/chrome-style';

export function LeftBar({
  showLeftPanel,
  previewing = false,
  chatHidden,
  streamStatus,
  onToggleLeftPanel,
}: {
  /** The panel is open, so the bar has room for the wordmark and an active mark. */
  showLeftPanel: boolean;
  /**
   * The column is showing a hover preview: it has the width of an open column,
   * so the bar must draw its open layout. The toggle still OPENS the panel (the
   * preview is pointer state), which is why the label follows `showLeftPanel`.
   */
  previewing?: boolean;
  /**
   * The chat is hidden behind the editor, so the title row is collapsed with
   * it. The rail then keeps its own toggle: handing it to a row that is not on
   * screen would leave the column with no way back.
   */
  chatHidden: boolean;
  streamStatus?: AgentStreamStatus;
  onToggleLeftPanel: () => void;
}) {
  const label = withChord('toggleSidebar', showLeftPanel ? 'Collapse Sidebar' : 'Expand Sidebar');
  // A preview has an open column's width, so it draws the open bar — wordmark,
  // toggle on the trailing edge — without claiming the column is open.
  const expanded = showLeftPanel || previewing;
  // Only the FLOATING chrome gives the slot a height (`floating.css`); in the
  // flat chrome the bar keeps its own toggle and the rail keeps its row.
  const floatingChrome = useChromeStyle() === 'floating';
  const barRef = useRef<HTMLDivElement>(null);

  // Tell a macOS shell where this row is, so its native buttons sit on the same
  // line with equal margins. The PAGE is the only side that knows where the row
  // landed: the floating card starts one gutter in and down, the flat bar does
  // not. Re-sent on a chrome-style change; a browser and every other shell
  // ignore it.
  useEffect(() => {
    if (!expanded) return;
    reportTitlebarSlot(barRef.current, floatingChrome);
  }, [expanded, floatingChrome]);

  // A closed rail in a native shell hands the toggle to the title row; this
  // component then draws the bar's invisible box so the card below keeps its
  // line, and the title row owns the control.
  if (floatingChrome && railToggleBelongsToTitle(!expanded && !chatHidden)) return <BarSlot />;

  return (
    <div
      ref={barRef}
      data-float-bar="app"
      // The app name is the one content a FLOATING card cannot share with the
      // shell's own window controls: `floating.css` starts the card after them
      // only while this bar carries the name. With no name the narrow bar is
      // either kept whole (flat chrome) or replaced by the slot above, rather
      // than offset into an impossible width.
      {...(expanded ? { 'data-app-name': '' } : {})}
      className={`flex h-10 items-center titlebar-drag-region select-none ${
        // Open, the toggle takes the right edge of the card. The sidebar's
        // Select is 28px wide and ends 13px from the card edge, so its centre
        // is 27px in; the bar's own 1px border plus a 4px inset (`pr-1`) centres
        // the 44px rail row on that same line. Collapsed, the bar IS the rail
        // and the toggle leads it.
        expanded ? 'justify-between pr-1' : ''
      }`}
      {...dragRegionProps()}
    >
      {expanded ? (
        <span
          className="left-bar-wordmark relative flex items-center text-sm font-bold tracking-tight titlebar-no-drag"
          // The K is the app icon, so its centre sits on the rail's axis like
          // every dock mark: the 44px rail centres a 16.5px mark at 28px, which
          // is a 14px inset from the card's content edge. The shell's own inset
          // is a CSS decision (`floating.css`): a flat bar only pads its content
          // past the window controls, a floating card starts after them whole.
        >
          <BrandWordmark glow />
          <span className="absolute -top-0.5 -right-1.5 flex">
            <StreamStatusDot status={streamStatus} />
          </span>
        </span>
      ) : null}
      {/* The same row the dock's marks draw: 44px wide, 40px tall, one hover. */}
      <button
        type="button"
        onClick={onToggleLeftPanel}
        className={`flex h-10 w-11 flex-shrink-0 cursor-pointer items-center justify-center transition-colors titlebar-no-drag ${
          expanded ? 'text-ink' : 'text-ink/40 hover:bg-ink/5 hover:text-ink'
        }`}
        title={label}
        aria-label={label}
        aria-pressed={expanded}
      >
        <PanelLeft size={16} />
      </button>
    </div>
  );
}
