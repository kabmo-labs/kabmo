import { useEffect, useRef } from 'preact/hooks';
import { lazy } from 'preact/compat';
import type { ReactNode, RefObject } from 'preact/compat';
import { Group, Panel, type PanelImperativeHandle } from '@/client/components/layout/desktop-layout/resizer';
import { PanelSuspense } from '@/client/components/layout/desktop-layout/PanelSuspense';
import { ChatTimeline } from '@/client/components/workspace/chat-timeline/index';
import { usePanelCatalog, usePanelSlotPlugins } from '@/client/components/workspace/plugin-panel/resolve';
import { EditorPluginRail } from '@/client/components/workspace/editor/PluginRail';
import { ActivityBar } from '@/client/components/layout/ActivityBar';
import { useEditorDrop, type EditorDropResult } from '@/client/hooks/editor/use-editor-drop';
import { EditorDropOverlay } from '@/client/components/workspace/editor/EditorDropOverlay';
import { ResizeHandle } from '@/client/components/layout/desktop-layout/ResizeHandle';
import { RightColumn } from '@/client/components/layout/desktop-layout/RightColumn';
import type { PanelNavStyle } from '@/shared/lib/workspace/panel-nav';
import { useAvailableWidth } from '@/client/hooks/workspace/available-width';
import { readPanelWidths, useSnapResize } from '@/client/hooks/workspace/panel-resize';
import {
  HANDLE_WIDTH,
  MIN_EDITOR_PANEL_WIDTH,
  fillerMinWidth,
  type EditorWidthMode,
  type PanelWidths,
} from '@/shared/lib/workspace/panel-widths';
import { FLOATING_CARD_INSET_PX } from '@/shared/lib/workspace/floating-chrome';
import { resolveRightPanelCard, rightPanelChromeWidth } from '@/client/hooks/workspace/right-panel-card';
import { resolveWorkspacePanelWidths } from '@/shared/lib/workspace/workspace-panel-widths';

const Editor = lazy(() => import('@/client/components/workspace/editor/index').then((m) => ({ default: m.Editor })));

interface WorkspacePanelsProps {
  appSettings?: Record<string, any>;
  showEditor: boolean;
  /**
   * The chat column is collapsed: the editor's compact/full view took its
   * width. The chat STAYS MOUNTED (it owns the live stream and the composer)
   * but is sized to nothing and marked inert, so a run in progress is not
   * thrown away by widening a document.
   */
  chatHidden?: boolean;
  editorPanelRef: RefObject<PanelImperativeHandle | null>;
  showRightPanel: boolean;
  /**
   * The whole right side is on screen. When it is not, the activity rail goes
   * with the panels: the rail is how a view is CHOSEN, and a rail beside two
   * collapsed columns is a column of marks that switches nothing.
   */
  showRightSide: boolean;
  /** A built-in view id or a plugin panel key (`plugin:<id>/<panel>`). */
  activeRightPanel: string;
  /** The `plugin:<id>` whose panel owns the editor column, or null. */
  activeEditorPanelKey: string | null;
  onSelectEditorPanel: (panelKey: string | null) => void;
  rightPanelRef: RefObject<PanelImperativeHandle | null>;
  /** Remembered width per panel, keyed the same way the layout reports them. */
  panelWidths: PanelWidths;
  /** Whether the editor panel currently shows a source file or a diff. */
  editorWidthMode: EditorWidthMode;
  hasActiveContext: boolean;
  activeProjectPath?: string | null;
  openedFiles: any[];
  activeFileId: number | string | null;
  refreshKey: number;
  onSetActiveFileId: (id: number | string | null) => void;
  onCloseFile: (id: number | string) => void;
  /** Replace a diff tab with the plain editor tab for the same file. */
  onConvertDiffToEditor: (id: number | string) => void;
  onOpenFile: (file: any) => void;
  onRefreshWorkspace: () => void;
  /** The tab strip's menu: reopen a closed tab, copy a path, reveal a file. */
  onReopenClosed?: () => boolean;
  reopenableCount?: () => number;
  onCopyPath?: (tab: import('@kabmo-labs/kabmo-app-contracts/fs').OpenedFile) => void;
  onRevealInFiles?: (tab: import('@kabmo-labs/kabmo-app-contracts/fs').OpenedFile) => void;
  /** The outcome of a file dropped on the chat or the editor, for the toasts. */
  onDropResult?: (result: EditorDropResult) => void;
  onChangeRightPanel: (panel: string) => void;
  /** A panel body's own close control: the right column only. */
  onCloseRightPanel: () => void;
  /**
   * How the right column is navigated, when the rail is on: `rail` draws the
   * 44px activity bar, `tabs` draws the browser-style strip over a home page.
   * The DOM decides which is mounted; the setting decides what `tabs` means.
   */
  rightNav: PanelNavStyle;
  /** An explicit "open this view" for the right column; see `RightColumnProps`. */
  rightOpenRequest?: { panelKey: string; nonce: number } | null;
  /** The editor panel's corner control: put the editor column away. */
  onHideEditor: () => void;
  onSessionTitle: (title: string | null) => void;
  onPanelWidths: (patch: PanelWidths) => void;
  /**
   * The right panel is asked for but the group has no room for it.
   *
   * Reported upward because the CONTROL that asked lives in the navbar: a
   * toggle that flips a flag this layout ignores reads as a dead button, so the
   * owner of the flag is the one that has to explain the refusal.
   */
  onRightPanelSuppressed?: (suppressed: boolean | null) => void;
  /** The session title bar, spanning the chat column's width. */
  chatTopBar: ReactNode;
  /** The controls bar, spanning the right panel's width. */
  rightTopBar: ReactNode;
}

export function WorkspacePanels(props: WorkspacePanelsProps) {
  const {
    appSettings,
    showEditor,
    chatHidden = false,
    editorPanelRef,
    showRightPanel,
    showRightSide,
    activeRightPanel,
    activeEditorPanelKey,
    onSelectEditorPanel,
    rightPanelRef,
    panelWidths,
    editorWidthMode,
    hasActiveContext,
    activeProjectPath,
    openedFiles,
    activeFileId,
    refreshKey,
    onSetActiveFileId,
    onCloseFile,
    onConvertDiffToEditor,
    onOpenFile,
    onRefreshWorkspace,
    onReopenClosed,
    reopenableCount,
    onCopyPath,
    onRevealInFiles,
    onDropResult,
    onChangeRightPanel,
    onCloseRightPanel,
    rightNav,
    rightOpenRequest,
    onHideEditor,
    onSessionTitle,
    onPanelWidths,
    onRightPanelSuppressed,
    chatTopBar,
    rightTopBar,
  } = props;

  // Drops open a file over the CHAT or the EDITOR only; with no workspace they
  // can only be refused.

  const drop = useEditorDrop({ enabled: hasActiveContext, onResult: onDropResult });

  // The group's own area: the base every stored fraction is a share of, and the
  // budget the chat floor is subtracted from.
  const groupRef = useRef<HTMLDivElement>(null);
  const available = useAvailableWidth(groupRef);
  // A panel follows the group instantly while the area or the width mode is
  // moving, instead of re-targeting its 200ms transition on every tick.
  const snapResize = useSnapResize(available, chatHidden);

  // Every entry is `lazy()` at module scope, so a switch toggles CSS visibility.
  const catalog = usePanelCatalog();
  // A view moved to the LEFT falls back to the first view this column holds.
  const allPanels = usePanelCatalog('all');
  const movedToLeft = allPanels.some((panel) => panel.id === activeRightPanel && panel.side === 'left');
  const activePanel = catalog.find((panel) => panel.id === activeRightPanel) ?? (movedToLeft ? catalog[0] : undefined);
  const shownRightPanel = activePanel?.id ?? activeRightPanel;
  // The EDITOR column's plugin slot: a takeover, so this rail is its only switch.
  const editorPlugins = usePanelSlotPlugins();

  // The rail lives INSIDE the right card, so its width is chrome the body does not get.
  const rightChromeWidth = rightPanelChromeWidth(rightNav);

  // A switched-off view has no entry, so the panel falls back to the notice.
  const {
    editor: editorWidth,
    right: rightWidth,
    rightShown: rightPanelShown,
    rightSuppressed,
    editorMax: editorMaxSize,
    rightMax: rightMaxSize,
    rightMin: rightPanelMin,
    handleCount,
  } = resolveWorkspacePanelWidths({
      available,
      panelWidths,
      editorWidthMode,
      activeRightPanel: shownRightPanel,
      activePanel,
      showEditor,
      showRightPanel,
      chatHidden,
      rightChromeWidth,
      editorChromeWidth: FLOATING_CARD_INSET_PX,
    });

  const rightCard = resolveRightPanelCard({
    nav: rightNav,
    sideShown: showRightSide,
    suppressed: rightSuppressed,
    shown: rightPanelShown,
    width: rightWidth,
    minWidth: rightPanelMin,
    maxWidth: rightMaxSize,
  });

  // The refusal travels up to the toggle's owner; `null` before measurement.
  useEffect(() => {
    // `0` is the pre-measurement area as much as `null` is: the observer reports
    // it on the first frame, and the resolver answers "fits" for both.
    onRightPanelSuppressed?.(available == null || available <= 0 ? null : rightSuppressed);
  }, [available, rightSuppressed, onRightPanelSuppressed]);

  return (
    <div className="float-row float-row-inner flex flex-1 overflow-hidden">
      <Group
        orientation="horizontal"
        id="kabmo-layout"
        className="flex-1 min-w-0"
        groupRef={groupRef}
        onLayoutChanged={() => {
          // Persist only real drags: imperative restores and constraint
          // recomputes would otherwise rewrite the saved widths with the
          // clamped sizes they just derived from them.
          onPanelWidths(
            readPanelWidths({
              editorPanelRef,
              rightPanelRef,
              available,
              chatHidden,
              editorWidthMode,
              shownRightPanel,
              rightPanelOpen: rightPanelShown,
            }),
          );
        }}
      >
        <Panel
          id="center-panel"
          filler
          // Collapsed — not unmounted — in compact/full view: the chat holds the live
          // run, the composer draft and the scroll position across a widening.
          collapsed={chatHidden}
          minSize={fillerMinWidth({
            available,
            reservedPx:
              (showEditor ? editorWidth : 0) +
              (rightPanelShown ? rightWidth : rightCard.railVisible ? rightCard.width : 0) +
              handleCount * HANDLE_WIDTH,
          })}
        >
          <div data-float-stack className="relative flex h-full w-full flex-col">
            {/* The title overlays the transcript; the timeline's top padding keeps messages below it. */}
            <div className="chat-title-overlay pointer-events-none absolute inset-x-0 top-0 z-10">{chatTopBar}</div>
            <div className="relative h-full min-h-0" {...drop.dropProps} {...drop.captureDropProps} inert={chatHidden}>
              <EditorDropOverlay visible={drop.isDragging} />
              <ChatTimeline className="float-chat w-full h-full" appSettings={appSettings} onSessionTitle={onSessionTitle} />
            </div>
          </div>
        </Panel>
        {showEditor && !chatHidden && <ResizeHandle />}
        <Panel
          panelRef={editorPanelRef}
          id="editor-panel"
          defaultSize={editorWidth}
          minSize={MIN_EDITOR_PANEL_WIDTH + FLOATING_CARD_INSET_PX}
          maxSize={editorMaxSize}
          collapsed={!showEditor}
          // With the chat collapsed the editor is the surface that takes the
          // freed width, so it becomes the group's filler instead of chasing
          // the leftover through a px width. A px width here animated from the
          // old value to the new one while the chat was already 0, which left
          // the right panel parked mid-row and slid it back as the editor
          // caught up — the jump this replaces. As a filler it STRETCHES in the
          // same layout pass: no intermediate gap, no re-applied width, and the
          // right panel never leaves the right edge.
          filler={chatHidden}
          transitionMs={snapResize ? 0 : undefined}
        >
          <div data-float-card="editor" className="flex w-full h-full" {...drop.dropProps} {...drop.captureDropProps}>
            <EditorDropOverlay visible={drop.isDragging} />
            <EditorPluginRail
              activeKey={activeEditorPanelKey}
              onSelect={onSelectEditorPanel}
              plugins={editorPlugins}
            />
            <div className="relative flex-1 min-w-0 h-full">
            <PanelSuspense>
            <Editor
              className="w-full h-full"
              activeEditorPanelKey={activeEditorPanelKey}
              openedFiles={openedFiles}
              activeFileId={activeFileId}
              onSelectFile={onSetActiveFileId}
              onCloseFile={onCloseFile}
              onConvertDiffToEditor={onConvertDiffToEditor}
              refreshKey={refreshKey}
              onFileSaved={onRefreshWorkspace}
              // Quick open answers workspace-relative paths, so it goes through the
              // same opener every other surface uses — one id scheme per path.
              onOpenPath={(path) => onOpenFile({ path, name: path.split('/').pop() ?? path })}
              rootPath={activeProjectPath ?? null}
              onReopenClosed={onReopenClosed}
              reopenableCount={reopenableCount}
              onCopyPath={onCopyPath}
              onRevealInFiles={onRevealInFiles}
              onHidePanel={onHideEditor}
            />
            </PanelSuspense>
            </div>
          </div>
        </Panel>

        {rightPanelShown && <ResizeHandle />}
        <RightColumn
          panelRef={rightPanelRef}
          transitionMs={snapResize ? 0 : undefined}
          open={rightPanelShown}
          width={rightCard.width}
          minWidth={rightCard.minWidth}
          maxWidth={rightCard.maxWidth}
          catalog={catalog}
          shownPanel={shownRightPanel}
          selectedPanel={activeRightPanel}
          activePanelFound={Boolean(activePanel)}
          hasActiveContext={hasActiveContext}
          activeProjectPath={activeProjectPath}
          refreshKey={refreshKey}
          onRefresh={onRefreshWorkspace}
          onOpenFile={onOpenFile}
          onClose={onCloseRightPanel}
          navStyle={rightNav}
          onSelectPanel={onChangeRightPanel}
          {...(rightOpenRequest ? { openRequest: rightOpenRequest } : {})}
          topBar={rightPanelShown ? rightTopBar : null}
          rail={
            rightCard.railVisible ? (
              <ActivityBar
                side="right"
                activePanel={shownRightPanel}
                onChangePanel={onChangeRightPanel}
                isPanelOpen={rightPanelShown}
                hasActiveContext={hasActiveContext}
                activeProjectPath={activeProjectPath}
              />
            ) : null
          }
        />
      </Group>
    </div>
  );
}
