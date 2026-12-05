/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A workspace's header in the `modern` sidebar: the mark, the name, how many
 * chats it holds, and its control cluster — disclosure, folder workspace, new
 * chat and options.
 *
 * Differences from the classic header are presentation only, and each one is
 * there for a reason:
 *
 * - **It sticks.** Scrolling a long workspace used to leave the rows with no
 *   visible owner; the name is the only thing that says which project these
 *   chats belong to.
 * - **It states a count.** "3" answers "does this workspace have anything in
 *   it?" without expanding it, which is the question a collapsed row raises.
 * - **The mark keeps the accent.** A folder's colour is a fact the user chose;
 *   the classic header only shows it until hover, when the chevron replaces it.
 *   Here the accent is a dot beside the name, so it survives both states.
 *
 * ## The gutter is shared with the rows, numerically
 *
 * The icon column, the title column and the TRAILING column are the same columns
 * as a session row's (`common/session-row`): 4px of inset, a 16px slot (18px on
 * touch), then 8px before the text; and on the right, a 22px (28px on touch)
 * action box ending 3px (4px on touch) inside the list's content edge — half
 * the difference between it and the action row's 28px (36px) sort control.
 * Measured before this rule existed, the folder mark's centre sat at x=20 while
 * the row's status glyph sat at 24, the folder name at 34 while the session
 * title started at 40, and the two `⋯` triggers were 9px apart (8px vs 16px
 * from the panel edge) — three steps that made the list look like two lists. A
 * header that "looked about right" is what produced them: the pair has to be
 * stated, so it is stated here and in `session-row`.
 *
 * The list's content edge is the action row's (`modern/index.tsx` +
 * `.session-list-gutter`), which is why the trailing column needs only the
 * half-box difference: with a scrollbar taking 8px, the rows used to sit 8px
 * inside the sort icon and no inset could close that gap.
 *
 * The actions are the same components the classic header uses — the disclosure,
 * `folder` opens this workspace's panel session, `＋` opens a chat in THIS
 * folder and `⋯` is `WorkspaceOptionsMenu` — so the folder scope, pin, delete,
 * reveal, worktree and session-selection exist in both styles by construction.
 *
 * ## The sticky surface is the list's surface
 *
 * The header must be opaque — rows scroll underneath it — and the colour it
 * paints has to be the one the list sits on, or every folder draws a band.
 * `--theme-paper` is the desktop column's and the phone tabs panel's surface;
 * `--theme-canvas` is the phone's classic drawer (see `shared/lib/theme/chrome.ts`
 * and `workspace/panel-tabs`). `touch` alone cannot tell those apart — the tabs
 * body is paper while the classic drawer is canvas — so the caller states the
 * surface and a single `bg-canvas` for every phone header painted a lighter
 * stripe behind each folder inside the tabs panel.
 */

import { useRef, useState } from 'preact/hooks';
import { useStuckHeader } from '@/client/hooks/ui/stuck-header';
import type { ReactNode } from 'preact/compat';
import { ChevronRight, FolderOpen, MoreHorizontal, Pin, Plus, Users } from 'lucide-preact';
import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { anchorRectOf, type AnchorRect } from '@/shared/lib/ui/menu-anchor';
import { SelectionCheckbox } from '@/client/components/common/batch-selection/SelectionCheckbox';
import type { CategoryHeaderCheckbox } from '@/client/components/layout/session-sidebar/CategoryHeader';
import { getProjectIcon } from '@/shared/lib/workspace/project-icon';
import { projectAccentStyle } from '@/shared/lib/workspace/project-accent';
import { PRESSED_TOGGLE_CLASS } from '@/client/lib/ui/pressed';
import type { WorkspaceFolderData } from '@/shared/types';

export interface WorkspaceHeaderProps {
  folder: WorkspaceFolderData;
  isOpen: boolean;
  onToggleFolder: () => void;
  /** Rows the folder offers under the current archive filter. */
  sessionCount: number;
  checkbox: CategoryHeaderCheckbox | null;
  batchActive: boolean;
  showMenu: boolean;
  onToggleMenu: () => void;
  /** The `⋯` menu, dismissed by its own backdrop, Escape, or this call. */
  onCloseMenu: () => void;
  onNewSession: () => void;
  /** Open this folder's workspace: its panels, grouped under a per-folder id. */
  onOpenWorkspacePanels: () => void;
  /** The URL is already on this folder's workspace session. */
  workspaceActive?: boolean;
  /** The menu body, drawn in a portalled panel while open. */
  menu?: ReactNode;
  /** Taller row and larger tap targets for the phone drawer. */
  touch?: boolean;
  /**
   * The surface the list sits on. The phone has two: the tabs panel is paper,
   * the classic drawer is canvas. `touch` sets density only.
   */
  surface?: 'paper' | 'canvas';
}

export function WorkspaceHeader({
  folder,
  isOpen,
  onToggleFolder,
  sessionCount,
  checkbox,
  batchActive,
  showMenu,
  onToggleMenu,
  onCloseMenu,
  onNewSession,
  onOpenWorkspacePanels,
  workspaceActive = false,
  menu,
  touch = false,
  surface = 'paper',
}: WorkspaceHeaderProps) {
  const ProjectIcon = getProjectIcon(folder.icon);
  const accent = folder.accentColor || undefined;
  const accentStyle = projectAccentStyle(accent) as unknown as Record<string, string>;
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Captured when the menu OPENS, not while it is open: the list scrolls under
  // it, so a rectangle read on every render would drag the panel along with the
  // rows instead of leaving it where the click put it.
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  // A surface only while PINNED: at rest the header is the first line of the
  // list and any fill is a band across a uniform sidebar. Once rows slide under
  // it, it needs a field of its own — that is the state `data-stuck` marks.
  const headerRef = useRef<HTMLDivElement>(null);
  const stuck = useStuckHeader(headerRef);

  return (
    <div
      ref={headerRef}
      data-stuck={stuck ? '' : undefined}
      className={`group/ws sticky top-0 z-10 -mx-1 flex items-center gap-1 rounded-md px-1 text-xs font-semibold text-ink glass-sticky ${
        touch ? 'h-8' : 'h-[26px]'
      } ${surface === 'canvas' ? 'bg-canvas' : 'bg-paper'}`}
    >
      <button
        type="button"
        onClick={batchActive ? undefined : onToggleFolder}
        aria-expanded={isOpen}
        aria-label={`${folder.name}${isOpen ? ', collapse' : ', expand'}`}
        className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-left cursor-pointer hover:bg-ink/[0.04]"
      >
        {checkbox ? (
          <SelectionCheckbox
            size="md"
            checked={checkbox.checked}
            indeterminate={checkbox.indeterminate}
            label={checkbox.label}
            onChange={checkbox.onChange}
          />
        ) : (
          <span className={`relative flex shrink-0 items-center justify-center ${touch ? 'h-[18px] w-[18px]' : 'h-4 w-4'}`}>
            {folder.customIconUrl ? (
              <img
                src={folder.customIconUrl}
                alt=""
                className="h-[15px] w-[15px] shrink-0 rounded-xs object-contain"
                referrerPolicy="no-referrer"
              />
            ) : (
              <ProjectIcon size={15} className="project-accent-mark text-ink/70" style={accentStyle} />
            )}
          </span>
        )}

        <span className="glass-sticky-label truncate text-[13px] font-semibold tracking-tight">{folder.name}</span>
        {folder.isShared && (
          <Users
            size={10}
            className="shrink-0 text-ink/40"
            aria-label={`Shared by ${folder.ownerName ?? 'another account'}`}
          />
        )}
        {folder.isPinned && <Pin size={10} className="shrink-0 text-ink/45" />}

        {/* The accent as a dot: the icon column keeps the chevron's slot, so the
            colour needs a place that is not hover-dependent. */}
        {accent && !checkbox && (
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: accent }} />
        )}

        <span className="glass-sticky-label shrink-0 font-mono text-[10px] font-normal tabular-nums text-ink/35">{sessionCount}</span>
      </button>

      {/* `pr-[3px]` on the desktop and `pr-1` on touch: the action cluster ends
          on the SAME inset as a session row's trailing column
          (`common/session-row`) — half the difference between the 22px (28px)
          `⋯` box and the action row's 28px (36px) sort control — so the two
          `⋯` columns and the sort icon share one centre. The list's content
          edge is the action row's content edge (`.session-list-gutter`), which
          is what makes that half difference the whole story. */}
      {!batchActive && (
        <div className={`flex shrink-0 items-center gap-0.5 ${touch ? 'pr-1' : 'pr-[3px]'}`}>
          {/* `chevron · folder · ＋ · ⋯` in both densities: the disclosure
              stays first (as touch rows state it), and the workspace button
              groups the folder's panels beside it instead of inside the name
              toggle (a button cannot nest). */}
          <button
            type="button"
            title={isOpen ? 'Collapse workspace' : 'Expand workspace'}
            aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${folder.name}`}
            aria-expanded={isOpen}
            onClick={onToggleFolder}
            className={`flex items-center justify-center rounded text-ink/40 transition-colors cursor-pointer hover:bg-ink/10 hover:text-ink ${
              touch ? 'h-7 w-7' : 'h-[22px] w-[22px]'
            }`}
          >
            <ChevronRight
              size={touch ? 14 : 12}
              className={`transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
            />
          </button>

          <button
            type="button"
            title={`Workspace panels for ${folder.name}`}
            aria-label={`Open workspace panels for ${folder.name}`}
            aria-pressed={workspaceActive}
            onClick={(event) => {
              event.stopPropagation();
              onOpenWorkspacePanels();
            }}
            className={`flex items-center justify-center rounded transition-colors cursor-pointer ${
              workspaceActive ? PRESSED_TOGGLE_CLASS : 'text-ink/40 hover:bg-ink/10 hover:text-ink'
            } ${touch ? 'h-7 w-7' : 'h-[22px] w-[22px]'}`}
          >
            {/* The folder action names THIS workspace, so it carries the
                workspace's own accent like the mark does. The generated hue
                (330, pink) made it read as an unrelated folder — reported as
                "folder workspace warnanya pink". */}
            <FolderOpen size={touch ? 15 : 12} className="project-accent-mark" style={accentStyle} />
          </button>

          <button
            type="button"
            title="New Session"
            aria-label={`New session in ${folder.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onNewSession();
            }}
            className={`flex items-center justify-center rounded text-ink/40 transition-colors cursor-pointer hover:bg-ink/10 hover:text-ink ${
              touch ? 'h-7 w-7' : 'h-[22px] w-[22px]'
            }`}
          >
            <Plus size={touch ? 15 : 12} />
          </button>

          <div className="relative flex items-center">
            <button
              ref={triggerRef}
              type="button"
              title={`Options for ${folder.name}`}
              aria-label={`Options for ${folder.name}`}
              aria-haspopup="menu"
              aria-expanded={showMenu}
              onClick={(event) => {
                event.stopPropagation();
                if (triggerRef.current) setAnchor(anchorRectOf(triggerRef.current));
                onToggleMenu();
              }}
              className={`flex items-center justify-center rounded text-ink/40 transition-colors cursor-pointer hover:bg-ink/10 hover:text-ink ${
                touch ? 'h-7 w-7' : 'h-[22px] w-[22px]'
              }`}
            >
              <MoreHorizontal size={touch ? 15 : 12} />
            </button>
            {/* The menu body is the caller's: it owns the state the menu acts
                on (pin, delete confirmation, the worktree dialog). The PANEL is
                this file's, portalled and measured, because the header is a
                `sticky z-10` stacking context — a `z-50` child of it still
                painted under the NEXT workspace's sticky header. */}
            <AnchoredMenu
              anchor={showMenu && menu ? anchor : null}
              align="end"
              ariaLabel={`Options for ${folder.name}`}
              className="glass-popover w-44 rounded-md border border-ink/15 bg-paper py-1 text-xs shadow-lg"
              onClose={onCloseMenu}
            >
              {menu}
            </AnchoredMenu>
          </div>
        </div>
      )}
    </div>
  );
}
