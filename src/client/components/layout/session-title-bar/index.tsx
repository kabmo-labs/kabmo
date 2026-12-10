/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The session title bar: the app name while the left panel is hidden, the
 * title, its in-place rename and its action menu.
 *
 * It spans the CHAT TIMELINE's width (`data-session-title=""`), so the title is
 * centred over the conversation it names rather than over the whole window.
 * Nothing here is part of the control cluster: the two bars are separate cards.
 */

import { Loader2, MoreHorizontal, PanelLeft, PanelRight } from 'lucide-preact';
import type { NavbarSessionMenu } from '@/client/hooks/workspace/navbar-session-actions';
import { SessionActionsMenu } from '@/client/components/common/session-actions-menu';
import { useRowMenu } from '@/client/components/common/session-actions-menu/row-menu';
import { BrandWordmark } from '@/client/components/common/brand-wordmark';
import { WorkspaceMark } from '@/client/components/common/workspace-mark';
import { StreamStatusDot } from '@/client/components/common/StreamStatusDot';
import { useInlineRename } from '@/client/hooks/ui/inline-rename';
import { useSessionRenaming } from '@/client/hooks/workspace/renaming-sessions';
import { dragRegionProps, railToggleBelongsToTitle, titlebarInsetLeft } from '@/client/lib/desktop/titlebar';
import { titlebarPaddingLeft } from '@/shared/lib/ui/titlebar';
import { CONTROL_BOX, CONTROL_BOX_PX, railAlignedInset } from '@/client/lib/ui/control-plate';
import { withChord } from '@/client/lib/ui/with-chord';
import type { AgentStreamStatus } from '@/shared/lib/chat/omp/status';
import { useChromeStyle } from '@/client/hooks/ui/chrome-style';
import type { WorkspaceFolderData } from '@/shared/types';

export function SessionTitleBar({
  sessionTitle,
  folder,
  sessionId,
  sessionActions,
  streamStatus,
  sidebarOpen,
  leftBarVisible,
  onExpandSidebar,
  rightSideHidden,
  onToggleRightSide,
}: {
  sessionTitle: string | null;
  /** The workspace folder the session belongs to, drawn before the title:
   *  `FOLDER / Session title`, so two chats with the same name are told apart. */
  folder?: WorkspaceFolderData | null;
  sessionId?: string | null;
  sessionActions?: NavbarSessionMenu;
  /** The live channel dot beside the wordmark. */
  streamStatus?: AgentStreamStatus;
  /** The left column is on screen. */
  sidebarOpen: boolean;
  /**
   * The left column's own bar is on screen, even when the panel is closed to
   * its rail. It carries the sidebar toggle, so this bar must not draw a second
   * one beside the wordmark.
   */
  leftBarVisible: boolean;
  onExpandSidebar: () => void;
  /** The right side is put away. This bar then owns its toggle, because the
   *  controls bar that normally carries it is inside the hidden right column. */
  rightSideHidden: boolean;
  onToggleRightSide: () => void;
}) {
  // The FLOATING shell is the exception: it moves the controls bar out of the
  // collapsed column and onto this row, so that card owns the toggle and a
  // second one here would be a duplicate control. Same document attribute the
  // stylesheet paints from, so the two cannot disagree about the arrangement.
  const floatingChrome = useChromeStyle() === 'floating';
  const toggleInTitle = rightSideHidden && !floatingChrome;
  // The title is renamed in place here, the way a sidebar row is: the overflow
  // menu offers Rename and the bar swaps its label for the field.
  const rename = useInlineRename(sessionTitle ?? '', sessionActions?.onRename);
  const menu = useRowMenu();
  // The title menu's "Rename with AI" acts on the session on screen, whose
  // sidebar row may be scrolled out of view — so the bar says the wait is
  // happening even when the row that started it is not on screen.
  const renaming = useSessionRenaming(sessionId);
  const hasSessionActions = Boolean(
    sessionActions && (sessionActions.onRename || sessionActions.onRenameWithAi || sessionActions.onArchive || sessionActions.onDelete),
  );
  // The left bar normally carries the toggle. This row owns it in two states:
  // a fully collapsed column (no rail, width 0) hides that bar, and a rail
  // closed under a native shell's own window controls has no room past them
  // (`LeftBar` renders a slot then). Only the first case pads by the shell
  // inset; the second keeps the row's `pl-6` — the app-name position — because
  // the row itself already starts after the rail. When the chat is hidden this
  // row is collapsed with it (CSS removes it from the tab order) and the bar
  // keeps its own toggle.
  const leftToggleInTitle = !sidebarOpen && !leftBarVisible;
  const railToggleInTitle = floatingChrome && railToggleBelongsToTitle(!sidebarOpen && leftBarVisible);
  const expandToggleInTitle = leftToggleInTitle || railToggleInTitle;

  return (
    <div
      data-session-title=""
      className={`relative flex items-center gap-2 pl-6 ${toggleInTitle ? 'pr-10' : 'pr-4'} titlebar-drag-region select-none`}
      style={leftToggleInTitle ? { paddingLeft: titlebarInsetLeft(titlebarPaddingLeft('0.75rem')) } : undefined}
      {...dragRegionProps()}
    >
      {toggleInTitle ? (
        <button
          type="button"
          onClick={onToggleRightSide}
          // The same axis as the rail's marks and the controls bar's toggle:
          // the column's right edge, inset by half the rail/box difference.
          style={{ right: railAlignedInset(CONTROL_BOX_PX.desktop) }}
          className={`${CONTROL_BOX.desktop} absolute hover:bg-ink/10 transition-colors text-ink/60 hover:text-ink cursor-pointer titlebar-no-drag`}
          title={withChord('toggleRightPanel', 'Show Right Side')}
          aria-label={withChord('toggleRightPanel', 'Show Right Side')}
        >
          <PanelRight size={16} />
        </button>
      ) : null}
      {expandToggleInTitle ? (
        <button
          type="button"
          onClick={onExpandSidebar}
          className={`${CONTROL_BOX.desktop} flex-shrink-0 hover:bg-ink/10 transition-colors text-ink/60 hover:text-ink cursor-pointer titlebar-no-drag`}
          title={withChord('toggleSidebar', 'Expand Sidebar')}
          aria-label={withChord('toggleSidebar', 'Expand Sidebar')}
        >
          <PanelLeft size={16} />
        </button>
      ) : null}
      {/* While the left panel is hidden, its 44px bar has no room for the app
          name, so the wordmark leads the session title here. Open, the name
          stays in the left bar above the dock. */}
      {sidebarOpen ? null : (
        <>
          <span className="relative flex flex-shrink-0 items-center titlebar-no-drag">
            <BrandWordmark glow />
            <span className="absolute -top-0.5 -right-1.5 flex">
              <StreamStatusDot status={streamStatus} />
            </span>
          </span>
          <span className="shrink-0 text-xs text-ink/35" aria-hidden="true">/</span>
        </>
      )}
      <div className="flex min-w-0 items-center gap-1.5 titlebar-no-drag">
        {rename.isEditing ? (
          <input
            ref={rename.inputRef}
            autoFocus
            value={rename.draft}
            onInput={(e) => rename.setDraft(e.currentTarget.value)}
            onKeyDown={rename.handleKeyDown}
            onBlur={rename.handleBlur}
            className="w-48 min-w-0 bg-paper border border-ink/25 rounded px-1.5 py-0.5 text-xs text-ink font-semibold outline-none focus:border-ink/50"
            title="Session title"
            aria-label="Session title"
          />
        ) : (
          <>
            <span className="session-title-label flex min-w-0 items-center gap-1.5 font-semibold text-xs text-ink">
              {sessionTitle && folder ? (
                <>
                  <WorkspaceMark folder={folder} size={12} className="text-ink/50" />
                  <span className="min-w-0 max-w-[45%] truncate uppercase tracking-wide text-ink/45" title={folder.name}>
                    {folder.name}
                  </span>
                  <span className="shrink-0 text-ink/35" aria-hidden="true">/</span>
                </>
              ) : null}
              <span className="min-w-0 truncate">
                {sessionTitle ? sessionTitle.charAt(0).toUpperCase() + sessionTitle.slice(1) : 'No session selected'}
              </span>
            </span>
            {renaming && (
              <Loader2
                size={12}
                className="animate-spin text-ink/50 shrink-0"
                role="status"
                aria-label="Generating a session name…"
              />
            )}
            {hasSessionActions && (
              <button
                type="button"
                onClick={menu.openBelow}
                title="Session actions"
                aria-label="Session actions"
                aria-haspopup="menu"
                aria-expanded={menu.anchor !== null}
                className="p-1 rounded text-ink/40 hover:text-ink hover:bg-ink/10 cursor-pointer flex-shrink-0"
              >
                <MoreHorizontal size={14} />
              </button>
            )}
          </>
        )}
      </div>

      {menu.anchor && sessionActions && (
        <SessionActionsMenu
          anchor={menu.anchor}
          isArchived={sessionActions.isArchived}
          onRename={sessionActions.onRename ? rename.startRename : undefined}
          onRenameWithAi={sessionActions.onRenameWithAi}
          onArchive={sessionActions.onArchive}
          onDelete={sessionActions.onDelete}
          onClose={menu.close}
        />
      )}
    </div>
  );
}
