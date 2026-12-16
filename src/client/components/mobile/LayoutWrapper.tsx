import { useCallback, useEffect, useState } from 'preact/hooks';
import { useSearchParams } from '@/client/lib/router/search-params';
import { clearBranchParams, newSessionParams } from '@/client/lib/router/branch-params';
import { useMobileWorkspacePanels } from '@/client/hooks/workspace/mobile-workspace-panels';
import { useKabmoEvent } from '@/client/hooks/ui/window-event';
import { useMobileBackStack } from '@/client/hooks/workspace/mobile-back';
import { useFileTabs } from '@/client/hooks/workspace/file-tabs';
import { useMobileDrawerReveals, type MobileScreen } from '@/client/components/mobile/mobile-drawer-reveals';
import type { SettingsCategoryId } from '@/shared/types';
import { MobileMainView } from '@/client/components/mobile/MainView';
import { WindowAura } from '@/client/components/layout/WindowAura';
import { ShellNotice } from '@/client/components/layout/ShellNotice';
import { MobileSessionSidebar } from '@/client/components/mobile/SessionSidebar';
import { MobileRightSidebar } from '@/client/components/mobile/RightSidebar';
import { MobileFullEditor } from '@/client/components/mobile/mobile-right-sidebar/FullEditor';
import { MobileFullDiff } from '@/client/components/mobile/mobile-right-sidebar/FullDiff';
import { SettingsModal } from '@/client/components/settings/LazyModal';
import { activeProjectForSession, effectiveRootFor } from '@/shared/lib/workspace/active-project';
import { spawnCwdForNewSession, triggerSessionPrewarm } from '@/shared/lib/omp/session/prewarm';
import { useSidebarData } from '@/client/hooks/chat/omp/session-list';
import { useMissingFiles } from '@/client/hooks/workspace/missing-files';
import { startPendingSession } from '@/client/hooks/chat/omp/pending-sessions';
import { useToasts } from '@/client/hooks/ui/toasts';
import { useEditorDrop, type EditorDropResult } from '@/client/hooks/editor/use-editor-drop';
import { EditorDropOverlay } from '@/client/components/workspace/editor/EditorDropOverlay';
import { PluginBootstrap } from '@/client/lib/plugins/bootstrap';
import { mobileEditorFileFrom } from '@/client/components/mobile/open-file-payload';
import type { MobileSurfaceTabsData } from '@/client/components/mobile/mobile-right-sidebar/Tabs';
import { useLeftDock } from '@/client/hooks/workspace/left-dock';
import { useSessionStateContext } from '@/client/hooks/workspace/session-state/context';
import { startWorktreeSession } from '@/client/components/mobile/worktree-session';

interface MobileLayoutWrapperProps {
  onDesktopToggle?: () => void;
  appSettings?: Record<string, any>;
}

export function MobileLayoutWrapper({ onDesktopToggle, appSettings = {} }: MobileLayoutWrapperProps) {
  const { folders, isMock } = useSidebarData();
  // The placement state the panel-open event resolves against, and the session
  // the tab it writes belongs to — read once here rather than per drawer,
  // because the drawer that receives the selection is not mounted yet.
  const dock = useLeftDock();
  const { sessionId: stateSessionId } = useSessionStateContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const sessionParam = searchParams.get('sessionId');
  const sessionId = sessionParam ? (Number.isNaN(Number(sessionParam)) ? sessionParam : Number(sessionParam)) : null;
  const folderParam = searchParams.get('folderId');
  const folderId = folderParam ? (Number.isNaN(Number(folderParam)) ? folderParam : Number(folderParam)) : null;

  const [currentScreen, setCurrentScreen] = useState<MobileScreen>('main');
  const [surfaceOpen, setSurfaceOpen] = useState(false);
  // Bumped whenever a write lands so the workspace panels (explorer, git,
  // context) re-read from disk — the same signal the desktop layout passes down.
  const [refreshKey, setRefreshKey] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsCategory, setSettingsCategory] = useState<SettingsCategoryId>('appearance');
  const [autoOpenAddProvider, setAutoOpenAddProvider] = useState(false);

  const { folder: sessionFolder } = activeProjectForSession(folders, sessionId);
  const contextFolder = sessionFolder ?? (folderId ? folders.find(f => String(f.id) === String(folderId)) ?? null : null);
  // A worktree session runs outside its folder's project path: the phone draws
  // the same panels as the desktop, so it resolves the same root.
  const activeProjectPath = effectiveRootFor(folders, sessionId) ?? contextFolder?.project_path ?? null;
  const hasContext = !!contextFolder;

  const handleWorkspaceChanged = useCallback(() => setRefreshKey(k => k + 1), []);
  const handleOpenTab = useCallback(() => setSurfaceOpen(true), []);

  // One tab list for files and diffs, shared with the desktop editor through
  // the session blob. Selecting a tab of the other kind swaps the overlay.
  const {
    openedFiles,
    activeFileId,
    setActiveFileId,
    handleOpenFile: openFileTab,
    handleCloseFile,
  } = useFileTabs(activeProjectPath, stateSessionId, handleOpenTab);
  const activeFile = openedFiles.find((file) => file.id === activeFileId);
  const surfaceVisible = surfaceOpen && activeFile !== undefined;
  // `refreshKey` is what carries a deletion here: the Files panel's delete, an
  // agent `rm` that triggers a workspace refresh, and the editor's own save all
  // bump it.
  const mobileMissingIds = useMissingFiles(openedFiles, refreshKey);
  const surfaceTabs: MobileSurfaceTabsData = {
    files: openedFiles,
    missingIds: mobileMissingIds,
    onSelect: setActiveFileId,
    onClose: handleCloseFile,
  };

  // A session switch restores that session's tabs; the previous session's open
  // full-screen surface must not appear over the new one.
  useEffect(() => {
    setSurfaceOpen(false);
  }, [stateSessionId]);

  // The two drawers as SCREENS: which one a request opens, whether that request
  // was a header REVEAL, and how a finger drag summons or dismisses it. Swiping
  // is disabled while a full-screen surface owns the screen: the main screen
  // opens a drawer, and the open drawer swipes back to close.
  const drawers = useMobileDrawerReveals({
    dock,
    sessionId: stateSessionId,
    currentScreen,
    setCurrentScreen,
    swipeEnabled: !surfaceVisible && !settingsOpen,
  });

  const { pushToast } = useToasts();
  const handleDropResult = useCallback(
    (result: EditorDropResult) => pushToast(result.message, result.ok ? 'success' : 'error'),
    [pushToast],
  );

  // The Android shell's back button asks this layout first.
  //
  // The back gesture walks the screens innermost first. The hook owns the
  // subscription; the order is the layout's, because the layout owns the state.
  useMobileBackStack({
    editorOpen: surfaceVisible && !activeFile?.isDiff,
    diffOpen: surfaceVisible && Boolean(activeFile?.isDiff),
    settingsOpen,
    offMainScreen: currentScreen !== 'main',
    consumeEdgeBack: drawers.consumeEdgeBack,
    onCloseEditor: () => setSurfaceOpen(false),
    onCloseDiff: () => setSurfaceOpen(false),
    onCloseSettings: () => {
      setSettingsOpen(false);
      setAutoOpenAddProvider(false);
    },
    onReturnToMain: () => setCurrentScreen('main'),
  });

  // A phone drop is rare but real (an iPad with a trackpad). The target is the
  // whole layout, for the same reason the desktop one is: the full-screen
  // editor is mounted only once a file is open, so a target scoped to it could
  // never receive the first drop.
  const editorDrop = useEditorDrop({ enabled: hasContext, onResult: handleDropResult });

  // A roster row opens a subagent transcript in the chat timeline (the
  // `omp:view-subagent` listener there owns the URL). On the phone the chat is
  // a separate screen, so the tap must also bring it forward — otherwise the
  // transcript opens behind the drawer and the tap reads as a no-op.
  useKabmoEvent('omp:view-subagent', () => setCurrentScreen('main'));

  // Settings requests (e.g. the model dropdown asking for Settings → Providers
  // when no provider is configured) arrive on the same global channel the
  // desktop layout listens on. SettingsModal itself only reads the payload and
  // never opens, so the open has to be handled here.
  useKabmoEvent('omp:open-settings', (e) => {
    const detail = (e as CustomEvent<{ category?: SettingsCategoryId; autoOpenAdd?: boolean }>).detail;
    setSettingsCategory(detail?.category ?? 'appearance');
    setAutoOpenAddProvider(Boolean(detail?.autoOpenAdd));
    setSettingsOpen(true);
  });

  const handleSelectSession = (id: number | string) => {
    setSearchParams(prev => {
      // The branch hints describe a pending draft. A real session selected here
      // is not that draft, and the next New Session must not inherit them.
      const next = clearBranchParams(prev);
      next.set('sessionId', id.toString());
      // Navigating away from a session must also exit its transcript view.
      if (next.has('subagent')) next.delete('subagent');
      return next;
    }, { replace: true });
    setCurrentScreen('main');
  };

  // The drawer's primary action mirrors the desktop's: open the EMPTY
  // WORKSPACE — the landing, with a clean URL. A pending `new-…` chat would
  // name a session in the URL and grow a sidebar row before anything was
  // chosen; the landing's own workspace picker is where the choice belongs.
  const handleNewSession = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
    setCurrentScreen('main');
  };

  // Desktop parity: the `+` on a workspace header creates the pending session
  // INSIDE that folder, so the prewarmed cwd and the eventual spawn cwd are the
  // folder's — not whatever the active session resolved to.
  const handleNewSessionForFolder = (targetFolderId: number) => {
    const cwd = spawnCwdForNewSession(folders, sessionParam, targetFolderId);
    if (cwd) triggerSessionPrewarm(cwd);
    setSearchParams(
      prev => newSessionParams(prev, startPendingSession(targetFolderId), targetFolderId),
      { replace: true },
    );
    setCurrentScreen('main');
  };

  const handleOpenWorkspacePanels = useMobileWorkspacePanels({
    stateSessionId,
    drawers,
    setSearchParams,
    setCurrentScreen,
  });

  // Desktop parity: a worktree made from the phone's folder menu starts its chat
  // in it. The sequence lives in one module so both layouts share it.
  const handleNewWorktreeSession = (targetFolderId: number, worktreePath: string) =>
    startWorktreeSession(
      { setSearchParams, afterNavigate: () => setCurrentScreen('main') },
      targetFolderId,
      worktreePath,
    );

  const handleOpenFile = useCallback((file: unknown) => {
    const next = mobileEditorFileFrom(file, activeProjectPath);
    if (next?.path) openFileTab({ ...next, path: next.path });
  }, [activeProjectPath, openFileTab]);

  return (
    <div
      data-testid="app-root"
      data-mobile=""
      className="app-window flex flex-col h-dvh w-screen overflow-hidden bg-canvas text-ink font-sans selection:bg-ink selection:text-canvas relative"
    >
      <WindowAura />
      <ShellNotice isMock={isMock} />
      {/* The plugin system's boot, on the PHONE too. It is mounted at the top of
          the workspace on the desktop (`desktop-layout/index.tsx`), and without
          it here a phone had no plugin CONTEXT (so `usePanelInfo()` answered
          `{ sessionId: null, workspacePath: null }` and every plugin panel drew
          "no workspace" over a real one) and no content scripts at all — the
          panel still rendered, because the panel catalog loads the bundles on
          its own, so the failure looked like a plugin that half worked.
          `activeProjectPath` is the same value the desktop passes. */}
      <PluginBootstrap workspacePath={activeProjectPath} />
      {/* The drop target is the CHAT screen only, matching the desktop: the
          session drawer and the right panel are their own screens here, and
          "open this file" is not what either of them means. The full-screen
          editor owns its own target (it covers this one when open). */}
      <div
        className={`flex-1 min-h-0 w-full relative ${currentScreen === 'main' ? 'block' : 'hidden'}`}
        {...drawers.swipeHandlers}
        {...editorDrop.dropProps}
        {...editorDrop.captureDropProps}
      >
        <EditorDropOverlay visible={editorDrop.isDragging} />
        <MobileMainView
          activeSessionId={sessionId}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          onOpenSessionSidebar={drawers.openSessionDrawer}
          onOpenRightSidebar={drawers.openRightDrawer}
          appSettings={appSettings}
        />
      </div>

      <div data-mobile-screen="drawer" {...drawers.sessionScreen} {...drawers.swipeHandlers}>
        <MobileSessionSidebar
          activeSessionId={sessionId}
          onSelectSession={handleSelectSession}
          onNewSession={handleNewSession}
          onNewSessionForFolder={handleNewSessionForFolder}
          onOpenWorkspacePanels={handleOpenWorkspacePanels}
          onNewWorktreeSession={handleNewWorktreeSession}
          onClose={() => setCurrentScreen('main')}
          onDesktopToggle={onDesktopToggle}
          appSettings={appSettings}
          rootPath={activeProjectPath ?? undefined}
          refreshKey={refreshKey}
          onRefresh={handleWorkspaceChanged}
          onOpenFile={handleOpenFile}
          revealSignal={drawers.left}
        />
      </div>

      {/* Mounted only while the drawer is open: its panels (explorer, git,
          terminal, context) cost real CPU and fetch real data — a hidden
          phone drawer must not keep them alive behind the chat screen. The
          session screen above stays mounted on purpose: its status-ack effect
          must run even while the drawer is closed, and its stream poll is
          already inert when nothing is running. */}
      {drawers.rightScreen.mounted && (
        <div
          data-mobile-screen="drawer"
          {...drawers.swipeHandlers}
          className={drawers.rightScreen.className}
          style={drawers.rightScreen.style}
          data-presence={drawers.rightScreen.leaving ? 'leaving' : 'open'}
          inert={drawers.rightScreen.leaving}
        >
          <MobileRightSidebar
            enabled={hasContext}
            rootPath={activeProjectPath ?? undefined}
            refreshKey={refreshKey}
            onRefresh={handleWorkspaceChanged}
            onOpenFile={handleOpenFile}
            onClose={() => setCurrentScreen('main')}
            revealSignal={drawers.right}
          />
        </div>
      )}

      {surfaceOpen && activeFile && !activeFile.isDiff && (
        <MobileFullEditor
          file={activeFile}
          tabs={surfaceTabs}
          missing={mobileMissingIds.has(activeFile.id)}
          onClose={() => setSurfaceOpen(false)}
          onFileSaved={handleWorkspaceChanged}
        />
      )}

      {surfaceOpen && activeFile?.isDiff && (
        <MobileFullDiff
          file={activeFile}
          tabs={surfaceTabs}
          onClose={() => setSurfaceOpen(false)}
          onFileSaved={handleWorkspaceChanged}
        />
      )}

      {/* Single settings modal for the mobile layout, fed by omp:open-settings
          and by the sidebar's Settings button. */}
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          setAutoOpenAddProvider(false);
        }}
        initialCategory={settingsCategory}
        autoOpenAddProvider={autoOpenAddProvider}
        appSettings={appSettings}
      />
    </div>
  );
}
