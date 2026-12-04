import { ChevronDown, ChevronRight, FolderOpen, GitBranch, MessageSquare, Plus } from 'lucide-preact';
import { FolderItemMenu } from '@/client/components/mobile/mobile-session-sidebar/ItemMenu';
import { useSearchParams } from '@/client/lib/router/search-params';
import { MobileSessionRow, MOBILE_BRANCH_STYLE } from '@/client/components/mobile/mobile-session-sidebar/SessionRow';
import { SessionBranch, branchControlFor } from '@/client/components/common/session-branch';
import type { BranchControl } from '@/client/components/common/session-branch';
import type { ToastTone } from '@/shared/lib/ui/toast-duration';
import { buildSessionTree } from '@/shared/lib/workspace/session-tree';
import { useWorktreeDialog } from '@/client/components/mobile/mobile-session-sidebar/WorktreeDialog';
import { useSessionListShowMore } from '@/client/hooks/workspace/session-list-limit';
import { useExpandedSessions } from '@/client/hooks/workspace/expanded-sessions';
import { useWorkspaceFolderActions } from '@/client/hooks/workspace/workspace-folder-actions';
import { useSessionDelete } from '@/client/hooks/workspace/session-delete';
import { SessionDeleteModal } from '@/client/components/common/session-delete-modal';
import { getProjectIcon } from '@/shared/lib/workspace/project-icon';
import { projectAccentStyle } from '@/shared/lib/workspace/project-accent';
import { formatFullDate, relativeTimeAgo } from '@/shared/lib/workspace/relative-time';
import { isPendingSessionId } from '@kabmo-labs/kabmo-omp/session-core/default-title';
import { workspaceSessionId } from '@/shared/lib/workspace/workspace-session';
import { useSidebarData } from '@/client/hooks/chat/omp/session-list';
import type { SessionItemData, WorkspaceFolderData } from '@/shared/types';
import type { BatchBinding } from '@/client/components/common/batch-selection/types';
import { folderBatchState } from '@/client/components/common/batch-selection/folder-state';
import { SelectionCheckbox } from '@/client/components/common/batch-selection/SelectionCheckbox';
import { SessionRevealRow } from '@/client/components/mobile/mobile-session-sidebar/RevealRow';
import { folderGroupGap } from '@/client/components/mobile/mobile-session-sidebar/folder-gap';
import { PRESSED_TOGGLE_CLASS } from '@/client/lib/ui/pressed';

interface MobileSessionCategoryProps {
  folder: WorkspaceFolderData;
  activeSessionId: number | string | null;
  onSelectSession: (id: number | string) => void;
  onNewSessionForFolder: (folderId: number) => void;
  /** Open this folder's panels under its per-folder workspace session. */
  onOpenWorkspacePanels: (folderId: number) => void;
  /** Start a chat in a worktree made from this folder. */
  onNewWorktreeSession?: (folderId: number, worktreePath: string) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  showArchived?: boolean;
  sessionStatus?: Record<string, 'stream' | 'finish' | 'abort'>;
  onToast?: (message: string, type?: ToastTone) => void;
  /** Present only while a batch selection is active; absent is the normal list. */
  batch?: BatchBinding;
  /** Start a session selection scoped to this workspace, from its `⋯` menu. */
  onStartSessionSelection?: (folderId: number) => void;
  /** Drop a held prompt from its row's menu. */
  onCancelWait?: (waitId: string) => void;
}

export function MobileSessionCategory({
  folder,
  activeSessionId,
  onSelectSession,
  onNewSessionForFolder,
  onOpenWorkspacePanels,
  onNewWorktreeSession,
  isExpanded,
  onToggleExpand,
  showArchived = false,
  sessionStatus = {},
  onToast,
  batch,
  onStartSessionSelection,
  onCancelWait,
}: MobileSessionCategoryProps) {
  const { visibleCount, showMore, showLess, canShowLess } = useSessionListShowMore();
  // The phone's folder row opens the same dialog the desktop one does. Its state
  // lives in a hook so this row stays under the size ceiling.
  const worktreeDialog = useWorktreeDialog(folder, (worktreePath) =>
    onNewWorktreeSession?.(folder.id, worktreePath),
  );
  const { refresh, runStartedAtMap } = useSidebarData();
  const { expandedSessionIds, toggleSession } = useExpandedSessions();
  // The viewed transcript, so its session row dims while a roster entry is
  // open (desktop parity — same params, same rule).
  const [searchParams] = useSearchParams();
  const urlSubagentId = searchParams.get('subagent');
  const urlSessionId = searchParams.get('sessionId');
  const {
    confirmDelete,
    requestDelete,
    cancelDelete,
    handlePin,
    handleDelete,
    handleArchive,
    handleRename,
    handleRenameWithAi,
    handleOpenFolder,
  } = useWorkspaceFolderActions(folder, refresh, onToast);
  const sessionDelete = useSessionDelete();

  // The `⋯` menu closes itself around each action (`ItemMenu`), so these stay
  // plain: the reveal path is the one that used to leave the menu over its own
  // toast.
  const onPin = handlePin;
  const onDelete = handleDelete;
  const onOpenFolder = handleOpenFolder ?? undefined;

  // Archived rows are filtered first; the badge reports the visible set so the
  // count always matches what the list can actually show.
  const filteredSessions = (folder.sessions || []).filter((s) =>
    showArchived ? s.is_archived === 1 : s.is_archived !== 1
  );
  const ProjectIcon = getProjectIcon(folder.icon);
  const accentStyle = projectAccentStyle(folder.accentColor) as unknown as Record<string, string>;

  // Batch rules are shared with the desktop category (`folderBatchState`), so
  // the phone cannot offer a different scope, summary or pagination rule.
  const {
    folderCheckbox,
    sessionCheckboxes,
    folderSummary,
    toggleFolderSelection,
    rendered: visibleSessions,
    hiddenCount,
  } = folderBatchState({
    batch,
    folder,
    sessions: filteredSessions,
    showArchived,
    visibleCount,
    activeSessionId,
    sessionStatus,
  });
  const tree = buildSessionTree(visibleSessions);
  const listOpen = isExpanded || sessionCheckboxes;

  // Roots and descendants share this renderer, so the phone cannot draw a
  // child session differently from the row it hangs under.
  const renderSessionRow = (session: SessionItemData, control: BranchControl) => {
    const sessionKey = String(session.id);
    const isSessionActive = String(activeSessionId) === sessionKey;
    // While one of its subagents is being viewed, the row dims so the
    // highlighted leaf reads as the active one (desktop parity).
    const isViewingSubagent = isSessionActive && urlSessionId === sessionKey && Boolean(urlSubagentId);
    const pending = isPendingSessionId(sessionKey);
    return (
      <MobileSessionRow
        session={session}
        harness={session.harness}
        folderId={session.folder_id}
        isActive={isSessionActive && !isViewingSubagent}
        status={sessionStatus[sessionKey]}
        awaitingInput={Boolean(session.awaitingInput)}
        timeAgo={relativeTimeAgo(session.updated_at ?? session.created_at)}
        timeTitle={formatFullDate(session.updated_at ?? session.created_at)}
        runStartedAt={sessionStatus[sessionKey] === 'stream' ? runStartedAtMap[sessionKey] : undefined}
        expandable={control.expandable} isChild={control.isChild}
        isExpanded={control.isExpanded}
        onToggleExpand={control.onToggleExpand}
        onSelect={() => onSelectSession(session.id)}
        onArchive={() => handleArchive(session)}
        // A pending `new-…` chat has no transcript anywhere yet, so there is
        // nothing to delete and nothing to rename from.
        onDelete={pending ? undefined : () => sessionDelete.requestDelete(session)}
        onRename={pending ? undefined : (name) => void handleRename(session, name)}
        onRenameWithAi={pending ? undefined : () => void handleRenameWithAi(session)}
        waitingFor={session.waitingFor ? { title: session.waitingFor.title } : undefined}
        onCancelWait={
          session.waitingFor ? () => onCancelWait?.(session.waitingFor!.waitId) : undefined
        }
        selectable={sessionCheckboxes}
        selected={Boolean(batch?.selected.includes(sessionKey))}
        onToggleSelect={batch ? () => batch.toggle(sessionKey) : undefined}
      />
    );
  };

  const controlFor = (session: SessionItemData): BranchControl =>
    branchControlFor(session, tree.childrenOf, expandedSessionIds, toggleSession);

  return (
    <div className={folderGroupGap(listOpen)} data-testid="session-folder">
      <div
        onClick={batch ? undefined : onToggleExpand}
        // `py-1`, not `py-2`: the header's height is set by its own action
        // buttons (27px, `p-1.5` around a 15px glyph — the touch target), so
        // 8px of vertical padding made a folder header 43px against the 33px
        // of the session rows it stands in for. A closed folder is a row, and
        // two of them read as one list only if they are built like rows.
        // Measured on a 390px phone: 43px → 35px, 2px off a session row.
        className="flex items-center justify-between gap-2 py-1 cursor-pointer hover:bg-ink/5 rounded-lg select-none transition-colors"
      >
        <div className="flex items-center space-x-2 min-w-0">
          {folderCheckbox && folderSummary ? (
            <SelectionCheckbox
              size="md"
              checked={folderSummary.all}
              indeterminate={folderSummary.some}
              label={`Select ${folder.name}`}
              onChange={toggleFolderSelection}
            />
          ) : (
          <>
          {/* The folder glyph occupies the same 16px slot the session rows give
              their status/roster glyph, and the row carries NO leading inset of
              its own: the drawer list's `p-3` is the gutter, so this glyph starts
              at the same x as the New Session button above it (12px) and as the
              search field's frame. One left edge down the whole drawer. */}
          <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
            {folder.customIconUrl ? (
              <img
                src={folder.customIconUrl}
                alt=""
                className="w-[15px] h-[15px] rounded-xs object-contain"
                referrerPolicy="no-referrer"
              />
            ) : folder.iconType === 'chat' ? (
              <MessageSquare size={15} className="text-ink/80" />
            ) : (
              <ProjectIcon size={15} className="project-accent-mark text-ink/80" style={accentStyle} />
            )}
          </span>
          </>
          )}

          <span className="text-sm font-semibold text-ink truncate">
            {folder.name}
          </span>
        </div>

        <div className="flex items-center space-x-2 text-xs text-ink/60">
          <span className="font-mono text-[11px] text-ink/70">
            {filteredSessions.length}
          </span>

          {folder.project_path && (
            <GitBranch size={13} className="text-ink/50 ml-1" />
          )}

          {!batch && (
          <>
          <span className="flex items-center justify-center">
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpenWorkspacePanels(folder.id);
            }}
            className={`p-1.5 rounded-lg transition-colors ${
              String(activeSessionId) === workspaceSessionId(folder.id)
                ? PRESSED_TOGGLE_CLASS
                : 'hover:bg-ink/10 active:bg-ink/15 text-ink/60 hover:text-ink'
            }`}
            title="Workspace panels"
            aria-label={`Open workspace panels for ${folder.name}`}
            aria-pressed={String(activeSessionId) === workspaceSessionId(folder.id)}
          >
            <FolderOpen size={15} className="project-accent-mark" style={accentStyle} />
          </button>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onNewSessionForFolder(folder.id);
            }}
            className="p-1.5 rounded-lg hover:bg-ink/10 active:bg-ink/15 text-ink/60 hover:text-ink"
            title="New Session"
            aria-label={`New session in ${folder.name}`}
          >
            <Plus size={15} />
          </button>

          <FolderItemMenu
            folder={folder}
            canWorktree={Boolean(onNewWorktreeSession && folder.project_path)}
            onOpenFolder={onOpenFolder}
            onNewWorktree={onNewWorktreeSession ? () => worktreeDialog.open() : undefined}
            onSelectSessions={
              onStartSessionSelection ? () => onStartSessionSelection(folder.id) : undefined
            }
            confirmDelete={confirmDelete}
            onPin={onPin}
            onDelete={onDelete}
            onRequestDelete={requestDelete}
            onCancelDelete={cancelDelete}
          />
          </>
          )}
        </div>
      </div>

      {listOpen && (
        <div className="mt-0.5 space-y-0.5">
          {tree.roots.map((session) => {
            const sessionKey = String(session.id);
            const control = controlFor(session);
            return (
              <div key={session.id} className="space-y-0.5">
                {renderSessionRow(session, control)}
                {control.isExpanded && (
                  <SessionBranch
                    parentId={sessionKey}
                    hasSubagents={Boolean(session.hasSubagents)}
                    childrenOf={tree.childrenOf}
                    expandedIds={expandedSessionIds}
                    onToggle={toggleSession}
                    activeSessionId={activeSessionId === null ? null : String(activeSessionId)}
                    renderSession={renderSessionRow}
                    style={MOBILE_BRANCH_STYLE}
                  />
                )}
              </div>
            );
          })}

          <SessionRevealRow
            hiddenCount={sessionCheckboxes ? 0 : hiddenCount}
            canShowLess={!sessionCheckboxes && canShowLess}
            onShowMore={showMore}
            onShowLess={showLess}
          />

        </div>
      )}

      <SessionDeleteModal
        session={sessionDelete.pending}
        isDeleting={sessionDelete.isDeleting}
        error={sessionDelete.error}
        onClose={sessionDelete.cancelDelete}
        onConfirm={() => void sessionDelete.confirmDelete()}
      />

      {worktreeDialog.dialog}
    </div>
  );
}
