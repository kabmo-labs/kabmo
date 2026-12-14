import { useMemo, useState } from 'preact/hooks';
import type { TargetedMouseEvent } from 'preact';
import { Check, ChevronDown, Loader2, Menu, Plus } from 'lucide-preact';
import { getLastOpenedAt } from '@/shared/lib/workspace/session-state/store';
import { useSidebarData } from '@/client/hooks/chat/omp/session-list';
import { useAgentStreamStatus } from '@/client/hooks/chat/omp/status';
import { useSessionRenaming } from '@/client/hooks/workspace/renaming-sessions';
import { StreamStatusDot } from '@/client/components/common/StreamStatusDot';
import { BrandWordmark } from '@/client/components/common/brand-wordmark';
import { WorkspaceMark } from '@/client/components/common/workspace-mark';
import { HeaderControls } from '@/client/components/common/header-controls';
import { useHeaderEntries } from '@/client/components/common/header-panel-buttons/entries';
import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { VisibilityMenu } from '@/client/components/layout/VisibilityMenu';
import { NAVBAR_CONTROL, navbarControlItems, useNavbarControls } from '@/client/hooks/ui/navbar-controls';
import { useVisibilityMenuTrigger } from '@/client/hooks/ui/visibility-menu-trigger';
import { anchorRectOf, type AnchorRect } from '@/shared/lib/ui/menu-anchor';
import { dragRegionProps } from '@/client/lib/desktop/titlebar';
import { phoneRowStyle } from '@/client/lib/ui/phone-row';
import { CONTROL_CLUSTER_GAP } from '@/client/lib/ui/control-plate';
import { activeProjectForSession } from '@/shared/lib/workspace/active-project';

interface MobileHeaderProps {
  activeSessionTitle: string;
  activeSessionId: number | string | null;
  onOpenSessionSidebar: () => void;
  onOpenRightSidebar: () => void;
  onNewSession: () => void;
  onSelectSession: (id: number | string) => void;
}

interface RecentSession {
  id: number | string;
  title: string;
  folderName: string;
  /** Sort key: the user's last-open time when within the window, else the
   *  session file's modification time. */
  modified: number;
}

const MAX_RECENT_SESSIONS = 10;
/** A session is "recent" only while the user opened it within this window
 *  (mirrors the session-state store's idle TTL). */
const RECENT_OPEN_WINDOW_MS = 10 * 60 * 1000;

export function MobileHeader({
  activeSessionTitle,
  activeSessionId,
  onOpenSessionSidebar,
  onOpenRightSidebar,
  onNewSession,
  onSelectSession,
}: MobileHeaderProps) {
  const { folders } = useSidebarData();
  const activeFolder = useMemo(
    () => activeProjectForSession(folders, activeSessionId).folder,
    [folders, activeSessionId],
  );
  const streamStatus = useAgentStreamStatus();
  // The drawer's row spins from the same store, so the two surfaces cannot
  // disagree about whether a rename is running.
  const renaming = useSessionRenaming(activeSessionId);
  const [pickerAnchor, setPickerAnchor] = useState<AnchorRect | null>(null);
  // The phone's right-click: a long press on the header opens the same control
  // switch the desktop navbar has, so a button the user never presses can be
  // put away — and the menu keeps its row, which is the way back.
  const { hidden, setHidden } = useNavbarControls();
  const visibility = useVisibilityMenuTrigger();
  // Resolved here ONCE: the row and the menu must agree about which plugin
  // entries exist, including when one of them is switched off.
  const headerEntries = useHeaderEntries('mobile');

  // Recent sessions: archived rows are hidden. A session the user actually
  // opened in this tab within the last 10 minutes ranks by that open time
  // ("last opened by user"); sessions never opened here fall back to file
  // modification time so the picker is never empty on a fresh tab, and rows
  // whose open is older than the window drop out of the list.
  const recentSessions = useMemo<RecentSession[]>(() => {
    const now = Date.now();
    const rows: RecentSession[] = [];
    for (const folder of folders) {
      for (const session of folder.sessions ?? []) {
        if (session.is_archived === 1) continue;
        const lastOpenedAt = getLastOpenedAt(String(session.id));
        const modified = session.updated_at ? Date.parse(session.updated_at) : 0;
        // Within the window: the open time is the ranking key. Without a
        // recorded open, keep the row only if the file is itself recent.
        const sortKey = lastOpenedAt !== undefined && now - lastOpenedAt <= RECENT_OPEN_WINDOW_MS
          ? lastOpenedAt
          : modified;
        if (lastOpenedAt !== undefined && now - lastOpenedAt > RECENT_OPEN_WINDOW_MS) continue;
        rows.push({
          id: session.id,
          title: session.title,
          folderName: folder.name,
          modified: sortKey,
        });
      }
    }
    return rows
      .sort((a, b) => b.modified - a.modified)
      .slice(0, MAX_RECENT_SESSIONS);
  }, [folders]);

  const displayTitle = activeSessionTitle
    ? activeSessionTitle.charAt(0).toUpperCase() + activeSessionTitle.slice(1)
    : 'New session';

  return (
    <header
      data-mobile-header-row=""
      className={`flex-shrink-0 bg-canvas border-b border-ink/10 flex items-center justify-between ${CONTROL_CLUSTER_GAP} px-3 z-20 titlebar-drag-region select-none`}
      {...dragRegionProps()}
      {...visibility.surfaceProps}
      // The floating split cards sit at the window's gutter, so the row's
      // horizontal inset is a CSS variable the floating rule lowers from the
      // classic 12px to the 5px gutter. `phoneRowStyle` still contributes the
      // shell and safe-area floors around it.
      style={phoneRowStyle('var(--mobile-header-inset, 0.75rem)')}
    >
      {/* Left: hamburger, app title & session dropdown.
          `flex-1 min-w-0` is what makes the title the ONLY part that gives up
          width: the hamburger, wordmark and slash are `flex-shrink-0`, so the
          row shrinks to the control cluster's width and the picker truncates
          inside it. Without `flex-1` the row kept its max-content width and
          the picker's 150px button spilled over the reload control.

          The wordmark is drawn at EVERY width, and the width it needs is paid
          for by the control cluster rather than by the title: reload and sign
          out live in the `⋯` menu (`HeaderControls`), which is what keeps this
          row to the panel control plus that menu. Measured with a password set
          the cluster is 140px wide, leaving the title `vw − 285px` — 89px at
          390, 59px at 360. The earlier rule dropped the wordmark below 420px
          and kept reload/lock in the row instead; the brand was drawn on every
          other surface, so a phone read as a different app. */}
      <div data-mobile-header-card="menu" className="flex flex-shrink-0 items-center">
        <button
          type="button"
          onClick={onOpenSessionSidebar}
          className="w-9 h-9 rounded-lg hover:bg-ink/5 active:bg-ink/10 text-ink transition-colors flex-shrink-0 inline-flex items-center justify-center"
          title="Open Sessions"
          aria-label="Open Sessions"
        >
          <Menu size={20} strokeWidth={2} />
        </button>
      </div>

      <div data-mobile-header-title className="flex items-center space-x-2 flex-1 min-w-0 titlebar-no-drag">
        {/* The wordmark is drawn at EVERY width. The width it needs was bought
            back from the control cluster instead: reload and sign out moved
            into the `⋯` menu (`HeaderControls`), which is what pays for the
            wordmark plus the slash beside it. */}
        <span className="relative font-bold text-sm tracking-tight flex items-center flex-shrink-0">
          <BrandWordmark glow />
          <span className="absolute -top-0.5 -right-1.5 flex">
            <StreamStatusDot status={streamStatus} />
          </span>
        </span>

        <span className="text-ink/25 font-light text-xs flex-shrink-0 select-none">/</span>

        <div className="relative min-w-0 flex-1" data-testid="session-picker">
          <button
            type="button"
            onClick={(event: TargetedMouseEvent<HTMLButtonElement>) => {
              setPickerAnchor((was) => (was ? null : anchorRectOf(event.currentTarget)));
            }}
            className="tap-chip flex w-full flex-col items-start justify-center gap-0.5 text-[11px] font-semibold text-ink hover:text-ink/80 transition-colors py-0.5 min-w-0 text-left"
            title={displayTitle}
            aria-haspopup="menu"
            aria-expanded={pickerAnchor !== null}
          >
            {/* Two lines: the workspace on top so two chats with the same name
                are told apart, the session title below with the rest of the
                row. */}
            {activeSessionTitle && activeFolder ? (
              <span className="flex w-full min-w-0 items-center gap-1">
                <WorkspaceMark folder={activeFolder} size={12} className="text-ink/50" />
                <span
                  className="min-w-0 truncate text-[11px] uppercase leading-tight tracking-wide text-ink/45"
                  title={activeFolder.name}
                >
                  {activeFolder.name}
                </span>
              </span>
            ) : null}
            <span className="flex w-full min-w-0 items-center gap-1">
              <span className="min-w-0 flex-1 truncate text-[11px] leading-tight">{displayTitle}</span>
              {/* The phone's drawer row spins too, but the drawer is closed while
                  the user reads the chat — and "Rename with AI" is reachable from
                  the drawer alone, so without this the click would look like it
                  did nothing at all until the name changed. */}
              {renaming && (
                <Loader2
                  size={12}
                  className="animate-spin text-ink/50 flex-shrink-0"
                  role="status"
                  aria-label="Generating a session name…"
                />
              )}
              <ChevronDown size={13} className="text-ink/50 flex-shrink-0" />
            </span>
          </button>

          {/* Hangs under the title it belongs to, from the rectangle captured at
              the click. The panel used to be pinned to the title bar's inset,
              which put it at the screen's left edge instead of under this
              button; `placeMenu` also keeps a 288px panel inside a 320px phone
              by sliding it left rather than letting it run off the right edge. */}
          {pickerAnchor && (
            <AnchoredMenu
              anchor={pickerAnchor}
              align="start"
              className="w-72 bg-paper border border-ink/15 rounded-xl shadow-lg p-2 text-xs"
              onClose={() => setPickerAnchor(null)}
            >
              <button
                type="button"
                onClick={() => { setPickerAnchor(null); onNewSession(); }}
                className="w-full text-left px-3 py-2 rounded-lg bg-ink text-canvas flex items-center space-x-2 font-medium mb-1.5"
              >
                <Plus size={14} />
                <span>Start New Session</span>
              </button>

              <div className="px-2 py-1 text-[10px] uppercase font-bold text-ink/40">Recent Sessions</div>
              <div className="max-h-64 scrollbar-overlay-container space-y-0.5">
                {recentSessions.length === 0 ? (
                  <div className="px-2.5 py-2 text-ink/40 italic">No sessions yet</div>
                ) : (
                  recentSessions.map(s => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => { setPickerAnchor(null); onSelectSession(s.id); }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between space-x-2 transition-colors ${
                        String(activeSessionId) === String(s.id)
                          ? 'bg-ink/10 font-semibold text-ink'
                          : 'hover:bg-ink/5 text-ink/80'
                      }`}
                    >
                      <span className="min-w-0 flex flex-col">
                        <span className="truncate">
                          {s.title ? s.title.charAt(0).toUpperCase() + s.title.slice(1) : 'Untitled'}
                        </span>
                        <span className="truncate text-[10px] text-ink/40 font-mono">{s.folderName}</span>
                      </span>
                      {String(activeSessionId) === String(s.id) && <Check size={12} className="flex-shrink-0" />}
                    </button>
                  ))
                )}
              </div>
            </AnchoredMenu>
          )}
        </div>
      </div>

      {/* Right: the same cluster, in the same order as the desktop navbar. */}
      <div data-mobile-header-card="tools" className="flex flex-shrink-0 items-center">
        <HeaderControls
          layout="mobile"
          sessionId={activeSessionId == null ? null : String(activeSessionId)}
          showRightPanel={false}
          onToggleRightPanel={onOpenRightSidebar}
          entries={headerEntries}
          hidden={hidden}
        />
      </div>

      {visibility.anchor ? (
        <VisibilityMenu
          anchor={visibility.anchor}
          title="Navbar"
          align="right"
          // Only the controls this header actually draws: install is desktop
          // furniture, and a checkbox for one would hide nothing. Plugin
          // entries ARE drawn here, folded or not, so they get a row too.
          items={navbarControlItems([...headerEntries.inline, ...headerEntries.folded])
            .filter((item) => item.id !== NAVBAR_CONTROL.install)
            .map((item) => ({ ...item, removable: true }))}
          hidden={hidden}
          onToggle={setHidden}
          onClose={visibility.close}
        />
      ) : null}
    </header>
  );
}
