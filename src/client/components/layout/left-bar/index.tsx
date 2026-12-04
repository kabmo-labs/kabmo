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
 */

import { PanelLeft } from 'lucide-preact';
import { BrandWordmark } from '@/client/components/common/brand-wordmark';
import { StreamStatusDot } from '@/client/components/common/StreamStatusDot';
import type { AgentStreamStatus } from '@/shared/lib/chat/omp/status';
import { withChord } from '@/client/lib/ui/with-chord';
import { dragRegionProps } from '@/client/lib/desktop/titlebar';

export function LeftBar({
  showLeftPanel,
  streamStatus,
  onToggleLeftPanel,
}: {
  /** The panel is open, so the bar has room for the wordmark and an active mark. */
  showLeftPanel: boolean;
  streamStatus?: AgentStreamStatus;
  onToggleLeftPanel: () => void;
}) {
  const label = withChord('toggleSidebar', showLeftPanel ? 'Collapse Sidebar' : 'Expand Sidebar');

  return (
    <div
      data-float-bar="app"
      // The app name is the one content a FLOATING card cannot share with the
      // shell's own window controls: `floating.css` starts the card after them
      // only while this bar carries the name. A collapsed column keeps its
      // narrow bar under them rather than shifting the way back out of reach.
      {...(showLeftPanel ? { 'data-app-name': '' } : {})}
      className={`flex h-10 items-center titlebar-drag-region select-none ${
        // Open, the toggle takes the right edge of the card. The sidebar's
        // Select is 28px wide and ends 13px from the card edge, so its centre
        // is 27px in; the bar's own 1px border plus a 4px inset (`pr-1`) centres
        // the 44px rail row on that same line. Collapsed, the bar IS the rail
        // and the toggle leads it.
        showLeftPanel ? 'justify-between pr-1' : ''
      }`}
      {...dragRegionProps()}
    >
      {showLeftPanel ? (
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
          showLeftPanel ? 'text-ink' : 'text-ink/40 hover:bg-ink/5 hover:text-ink'
        }`}
        title={label}
        aria-label={label}
        aria-pressed={showLeftPanel}
      >
        <PanelLeft size={16} />
      </button>
    </div>
  );
}
