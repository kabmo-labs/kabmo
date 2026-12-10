/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One session row for the `modern` sidebar style, at both densities.
 *
 * ONE component for the desktop list and the phone drawer, because the row is
 * the same decision in both places: which chat is this, is it running, does it
 * have a roster, and what can I do to it. The densities differ in touch target
 * and in how the trailing column reveals itself — `touch` has no hover, so the
 * age and the actions trigger are drawn side by side — and in nothing else.
 *
 * Three facts are shared with the shipped rows rather than re-derived, because
 * each one has a bug behind it:
 *
 * - the rename state comes from `useSessionRenaming`, so a rename started in
 *   either style (or on the phone) is visible here immediately;
 * - the action menu is `SessionActionsMenu` + `useRowMenu`, so a new action
 *   appears in every row everywhere;
 * - `data-testid="session-item"` and the row's accessible names are unchanged,
 *   so the browser specs address the same thing in both styles.
 *
 * ## The gutter is shared with the workspace header, numerically
 *
 * 4px of inset, the leading slot (16px; 18px on touch), then 8px before the
 * text; and on the trailing side a 22px (28px on touch) box — the same numbers
 * `WorkspaceHeader` uses, so the status glyph sits under the folder mark, the
 * title under the folder name, and the two `⋯` triggers share one column.
 *
 * The right inset is 3px (4px on touch), which is exactly half the difference
 * between the trailing box and the chrome control it lines up with. The action
 * row's sort trigger is a 28px box (36px on touch); a row's `⋯` box is 22px
 * (28px). The list's content edge is the action row's content edge (see
 * `.session-list-gutter`), so centring the narrower box needs only that half
 * difference — the reported "titik tiga tidak lurus dengan sort". The age keeps
 * its 4px inset inside the box, which is the glyph's own inset, so at rest the
 * age ends on the sort icon's right edge and on hover the dots take its place
 * on that line. `WorkspaceHeader` states the same inset; the row and the header
 * move together.
 *
 * Touch has no hover to swap the two, so there the age gets the header's `＋`
 * column and the trigger keeps `⋯`: its right edge lands on the plus button's
 * right edge instead (see `TrailingSlot`). Desktop keeps the shared box above.
 *
 * ## The touch row is exactly as tall as the folder header
 *
 * `h-8` — 32px — is the workspace header's height on touch (`WorkspaceHeader`),
 * and the rows under it must match it or the list reads as two rhythms: a thin
 * name over tall items. The row's own height is driven by its tallest child,
 * the 28px trailing action box (`p-1.5` + a 16px glyph, see `TrailingSlot`), so
 * 2px of vertical padding lands on 32px. `py-0.5`, not a fixed `h-8`: a row that
 * carries a second line (a held prompt, a worktree badge) has to grow, and a
 * fixed height would clip it.
 *
 * ## Touch discloses the branch on the RIGHT
 *
 * The desktop row keeps its chevron in the leading slot, hover-revealed while a
 * run cue holds that slot. Touch has no hover, and the phone's folder header
 * already draws its disclosure at the trailing edge — so the touch row puts the
 * branch chevron last, after the age and `⋯`, in the same right rail as the
 * folder name (`mobile-session-sidebar/SessionRow` states the same rule). The
 * leading slot then reports state only, which is what keeps a running session's
 * subagents reachable: the chevron is never opacity-0 on a surface that cannot
 * hover it back.
 */

import type { TargetedMouseEvent } from 'preact';
import { ChevronDown, ChevronRight } from 'lucide-preact';
import { useInlineRename } from '@/client/hooks/ui/inline-rename';
import { useSessionRenaming } from '@/client/hooks/workspace/renaming-sessions';
import { SessionActionsMenu } from '@/client/components/common/session-actions-menu';
import { useRowMenu } from '@/client/components/common/session-actions-menu/row-menu';
import { StatusSlot } from '@/client/components/common/session-row/StatusSlot';
import { HarnessGlyph, HARNESS_GLYPH_SIZE } from '@/client/components/common/harness-glyph';
import type { BranchRowStyle } from '@/client/components/common/session-branch/style';
import { TrailingSlot } from '@/client/components/common/session-row/TrailingSlot';
import { SESSION_ROW_ATTENTION_CLASS } from '@/client/components/common/session-row/row-state';
import { WorktreeBadge } from '@/client/components/layout/session-sidebar/WorktreeBadge';
import type { SessionWorktreeInfo } from '@kabmo-labs/kabmo-worktree/types';

export type SessionRowDensity = 'compact' | 'touch';

/** What a subagent row under this chrome's rows borrows from it. */
export function sessionRowBranchStyle(touch: boolean): BranchRowStyle {
  return {
    inset: touch ? 'pl-1 pr-1' : 'pl-1 pr-[3px]',
    insetPx: 4,
    slotWidth: touch ? 18 : 16,
    markGap: 8,
    padding: touch ? 'py-0.5' : 'py-[7px]',
    glyph: touch ? HARNESS_GLYPH_SIZE.touch : HARNESS_GLYPH_SIZE.compact,
  };
}

export interface SessionRowProps {
  sessionId: string | number;
  title: string;
  /** Harness that ran this session (`omp-rpc`, `claude`, …). Absent draws no
   *  glyph, so a pre-harness row keeps its old alignment. */
  harness?: string;
  isActive?: boolean;
  isArchived?: boolean;
  status?: 'stream' | 'finish' | 'abort';
  awaitingInput?: boolean;
  timeAgo?: string | null;
  /** Full timestamp shown as the age's hover tooltip. */
  timeTitle?: string | null;
  /** Epoch ms this row's live run started; the timestamp slot counts instead
   *  of showing the age. Absent for a settled row. */
  runStartedAt?: number;
  worktree?: SessionWorktreeInfo;
  /** The row's prompt is held until another session finishes. */
  waitingFor?: { title: string | null };
  /** Whether this row can expand its branch (child sessions and subagents). */
  expandable?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: (event: TargetedMouseEvent<HTMLElement>) => void;
  /** Drawn inside a parent's branch; a leaf child gets a child mark in its slot. */
  isChild?: boolean;
  /** The folder the row belongs to, so a child spawned from its menu lands in
   *  the right list before the server answers. */
  folderId?: number | string;
  onClick?: () => void;
  onRename?: (name: string) => void;
  onRenameWithAi?: () => void;
  onArchive?: () => void;
  /** Omitted for a chat that cannot be deleted yet (a pending `new-…` row). */
  onDelete?: () => void;
  onCancelWait?: () => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  density?: SessionRowDensity;
}

export function SessionRow({
  sessionId,
  title,
  harness,
  isActive = false,
  isArchived = false,
  status,
  awaitingInput = false,
  timeAgo,
  timeTitle,
  runStartedAt,
  worktree,
  waitingFor,
  expandable = false,
  isExpanded = false,
  onToggleExpand,
  isChild = false,
  folderId,
  onClick,
  onRename,
  onRenameWithAi,
  onArchive,
  onDelete,
  onCancelWait,
  selectable = false,
  selected = false,
  onToggleSelect,
  density = 'compact',
}: SessionRowProps) {
  const touch = density === 'touch';
  const renaming = useSessionRenaming(sessionId);
  const menu = useRowMenu();
  const {
    isEditing,
    draft,
    setDraft,
    inputRef,
    startRename,
    handleKeyDown,
    handleBlur,
  } = useInlineRename(title, onRename);
  const hasActions = Boolean(onRename || onArchive || onDelete || onCancelWait);
  const menuOpen = menu.anchor !== null;
  const waiting = Boolean(waitingFor);
  const displayTitle = title.charAt(0).toUpperCase() + title.slice(1);
  // The leading 16px slot is shared: on touch the branch disclosure lives there
  // while the slot is free (the same position desktop uses), and moves to the
  // trailing rail only while the slot reports a run or an in-flight rename —
  // the one time a leading chevron would sit under the spinner it shares the
  // slot with. Touch has no hover, so the leading chevron is PINNED rather
  // than revealed; `StatusSlot` owns that pin (`chevronPinned`).
  const liveRun = awaitingInput || status === 'stream' || waiting;
  const leadingBranchControl = expandable && Boolean(onToggleExpand) && (!touch || (!liveRun && !renaming));
  // In batch mode the row is a choice, so the disclosure is withdrawn the same
  // way the leading slot's is (`StatusSlot` swaps it for the checkbox).
  const trailingBranchControl =
    touch && !selectable && expandable && Boolean(onToggleExpand) && (liveRun || renaming);

  if (isEditing) {
    return (
      <div className={`flex w-full items-center rounded-lg bg-ink/10 ${touch ? 'px-2 py-1.5' : 'px-2 py-1'}`}>
        <input
          ref={inputRef}
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          aria-label="Session name"
          className="min-w-0 flex-1 rounded border border-ink/25 bg-paper px-2 py-0.5 text-xs text-ink outline-none focus:border-ink/50"
        />
      </div>
    );
  }

  return (
    <>
      <div
        data-testid="session-item"
        data-session-id={String(sessionId)}
        data-selected={selectable && selected ? 'true' : undefined}
        data-menu-open={menuOpen ? 'true' : undefined}
        onClick={selectable ? onToggleSelect : onClick}
        onContextMenu={hasActions && !selectable ? menu.openAtCursor : undefined}
        className={`group/item relative flex w-full items-center rounded-lg text-xs transition-colors select-none cursor-pointer ${
          touch ? 'py-0.5 pl-1 pr-1' : 'py-[7px] pl-1 pr-[3px]'
        } ${
          (selectable && selected) || menuOpen
            ? SESSION_ROW_ATTENTION_CLASS
            : isActive
              ? 'bg-ink/[0.08] font-medium text-ink'
              : 'text-ink/75 hover:bg-ink/[0.04] hover:text-ink'
        }`}
      >
        {/* The active marker is a POSITION cue, not a tint: a 2px bar survives a
            palette where `bg-ink/10` is nearly invisible, and it survives being
            read by someone who cannot separate two low-contrast greys. */}
        {isActive && !selectable && (
          <span aria-hidden="true" className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-ink" />
        )}

        <StatusSlot
          title={title}
          status={status}
          awaitingInput={awaitingInput}
          renaming={renaming}
          waitingFor={waitingFor}
          expandable={leadingBranchControl}
          isExpanded={isExpanded}
          onToggleExpand={leadingBranchControl ? onToggleExpand : undefined}
          child={isChild}
          selectable={selectable}
          selected={selected}
          onToggleSelect={onToggleSelect}
          touch={touch}
        />

        {/* The harness mark sits BETWEEN the leading slot and the name — the
            same order and size as the classic row (`SessionItem`): the leading
            slot owns the run cue, the mark answers "which agent wrote this?",
            and the name follows. Gated at the call site, because `HarnessGlyph`
            returns null and would leave its 6px gap behind on a row that has no
            harness (pre-harness and MOCK rows). */}
        {harness && (
          <span className="mr-1.5 flex shrink-0 items-center">
            <HarnessGlyph harness={harness} size={touch ? HARNESS_GLYPH_SIZE.touch : HARNESS_GLYPH_SIZE.compact} />
          </span>
        )}

        <span className={`flex min-w-0 flex-1 flex-col leading-snug ${isArchived ? 'text-ink/45' : ''}`}>
          <span className="min-w-0 truncate">{displayTitle}</span>
          {waiting && (
            <span className="truncate text-[10px] font-normal text-ink/40">
              waiting for {waitingFor?.title ?? 'another session'}
            </span>
          )}
          {worktree && <WorktreeBadge worktree={worktree} />}
        </span>

        {/* The touch rail states the folder header's three columns in the same
            order — `chevron · ＋/age · ⋯` — whenever the disclosure has to be
            here. A row without a trailing chevron (a leaf, or an idle branch
            row whose chevron is in the leading slot) still reserves the column:
            without it the age and `⋯` slide 28px right and stop lining up with
            the folder's `＋` and `⋯`. */}
        {touch && !selectable && hasActions && !trailingBranchControl && (
          <span aria-hidden="true" className="h-7 w-7 shrink-0" />
        )}

        {/* The touch row's branch disclosure, BEFORE the age and actions so it
            shares the folder header's leftmost rail column. Only a row whose
            leading slot is busy draws it here — an idle row keeps the chevron
            in that slot, sharing it with the run cue as `StatusSlot` pins it. */}
        {trailingBranchControl && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleExpand?.(event);
            }}
            title={isExpanded ? 'Collapse sessions and subagents' : 'Expand sessions and subagents'}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? 'Collapse sessions and subagents' : 'Expand sessions and subagents'}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-ink/55 transition-colors hover:bg-ink/10 hover:text-ink cursor-pointer"
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        )}

        <TrailingSlot
          timeAgo={timeAgo}
          timeTitle={timeTitle}
          runStartedAt={runStartedAt}
          touch={touch}
          menuOpen={menuOpen}
          onOpenMenu={hasActions && !selectable ? menu.openBelow : undefined}
        />
      </div>

      {menu.anchor && (
        <SessionActionsMenu
          anchor={menu.anchor}
          sessionId={sessionId}
          {...(harness ? { harness } : {})}
          {...(folderId !== undefined ? { folderId } : {})}
          isArchived={isArchived}
          onRename={onRename ? startRename : undefined}
          onRenameWithAi={onRenameWithAi}
          onArchive={onArchive}
          onDelete={onDelete}
          onCancelWait={onCancelWait}
          onClose={menu.close}
        />
      )}
    </>
  );
}
