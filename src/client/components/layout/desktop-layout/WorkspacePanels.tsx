import { lazy } from 'preact/compat';
import type { ReactNode, RefObject } from 'preact/compat';
import { Group, Panel, type PanelImperativeHandle } from '@/client/components/layout/desktop-layout/resizer';
import { PanelSuspense } from '@/client/components/layout/desktop-layout/PanelSuspense';
import { ChatTimeline } from '@/client/components/workspace/chat-timeline/index';
import { EditorPluginRail } from '@/client/components/workspace/editor/PluginRail';
import { ActivityBar } from '@/client/components/layout/activity-bar';
import { useEditorDrop, type EditorDropResult } from '@/client/hooks/editor/use-editor-drop';
import { EditorDropOverlay } from '@/client/components/workspace/editor/EditorDropOverlay';
import { ResizeHandle } from '@/client/components/layout/desktop-layout/ResizeHandle';
import { RightColumn } from '@/client/components/layout/desktop-layout/RightColumn';
import type { PanelNavStyle } from '@/shared/lib/workspace/panel-nav';
import { useRightPanelPeek, useRightPanelPeekSettled } from '@/client/hooks/workspace/right-panel-peek';
import { useChromeStyle } from '@/client/hooks/ui/chrome-style';
import { useRightPanelGeometry } from '@/client/hooks/workspace/right-panel-geometry';
import { readPanelWidths } from '@/client/hooks/workspace/panel-resize';
import {
  HANDLE_WIDTH,
  MIN_EDITOR_PANEL_WIDTH,
  fillerMinWidth,
  type EditorWidthMode,
  type PanelWidths,
} from '@/shared/lib/workspace/panel-widths';
import { FLOATING_CARD_INSET_PX } from '@/shared/lib/workspace/floating-chrome';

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
  /** The side is running its close motion; its chrome stays until it lands. */
  rightSideLeaving: boolean;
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
  /** Bring the sidebar back from full view (the chat title bar is collapsed there). */
  onExpandSidebar?: () => void;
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
    rightSideLeaving,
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
    onExpandSidebar,
    onSessionTitle,
    onPanelWidths,
    onRightPanelSuppressed,
    chatTopBar,
    rightTopBar,
  } = props;

  // Drops open a file over the CHAT or the EDITOR only; with no workspace they
  // can only be refused.

  const drop = useEditorDrop({ enabled: hasActiveContext, onResult: onDropResult });
  const peek = useRightPanelPeek({ view: activeRightPanel, open: showRightPanel, sideShown: showRightSide, leaving: rightSideLeaving, nav: rightNav });
  // The chrome style is the document attribute CSS paints from, so it is read
  // here rather than threaded down as a prop: the floating shell is the one
  // that keeps the controls bar on screen while the side it names is put away.
  const floatingChrome = useChromeStyle() === 'floating';
  // `rightSideLeaving` comes from the layout, which owns the side's presence:
  // the controls bar itself needs the same flag to pin over the shrinking card.

  // The column's geometry — width, card, catalog, and the rail's hover preview
  // — is one decision, owned by one hook. See `right-panel-geometry.ts`.
  const geometry = useRightPanelGeometry({
    panelWidths,
    editorWidthMode,
    showEditor,
    showRightPanel,
    showRightSide,
    chatHidden,
    activeRightPanel,
    rightNav,
    preview: peek.peek?.side === 'right' ? peek.peek.view : null,
    onSuppressed: onRightPanelSuppressed,
  });
  const {
    groupRef,
    available,
    snapResize,
    catalog,
    editorPlugins,
    activePanel,
    shownRightPanel,
    previewPanel,
    previewShown,
    editorWidth,
    rightWidth,
    rightPanelShown,
    editorMaxSize,
    handleCount,
    rightCard,
  } = geometry;
  useRightPanelPeekSettled(peek, showRightPanel, previewShown);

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
              (rightPanelShown ? rightWidth : rightCard.width) +
              handleCount * HANDLE_WIDTH,
          })}
        >
          <div data-float-stack className="relative flex h-full w-full flex-col">
            {/* The title overlays the transcript, whose `[data-chat-scroller]` pads by the
                bar's height; the bar's SIBLING is the hidden right side's controls card, so
                the title is the flex column that gives way and a long session name truncates
                before it. `z-30` beats the later grip (`z-10`) and rail (`z-20`). */}
            <div className="chat-title-overlay pointer-events-none absolute inset-x-0 top-0 z-30 flex">
              <div className="min-w-0 flex-1">{chatTopBar}</div>
              {floatingChrome && !showRightSide && !rightSideLeaving ? (
                <div data-float-right-bar="" className="presence-fade">
                  {rightTopBar}
                </div>
              ) : null}
            </div>
            <div data-editor-drop="" className="relative h-full min-h-0" {...drop.dropProps} {...drop.captureDropProps} inert={chatHidden}>
              <EditorDropOverlay visible={drop.isDragging} />
              <ChatTimeline className="float-chat w-full h-full" appSettings={appSettings} onSessionTitle={onSessionTitle} />
            </div>
          </div>
        </Panel>
        <ResizeHandle open={showEditor && !chatHidden} />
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
              onExpandSidebar={onExpandSidebar}
            />
            </PanelSuspense>
            </div>
          </div>
        </Panel>

        <ResizeHandle open={rightPanelShown} />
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
          preview={previewShown && previewPanel ? previewPanel.id : null}
          peek={peek}
          hasActiveContext={hasActiveContext}
          activeProjectPath={activeProjectPath}
          refreshKey={refreshKey}
          onRefresh={onRefreshWorkspace}
          onOpenFile={onOpenFile}
          onClose={onCloseRightPanel}
          navStyle={rightNav}
          onSelectPanel={onChangeRightPanel}
          {...(rightOpenRequest ? { openRequest: rightOpenRequest } : {})}
          topBar={rightPanelShown || rightSideLeaving || (previewShown && previewPanel && showRightSide) ? rightTopBar : null}
          rail={
            rightCard.railVisible || rightSideLeaving ? (
              <ActivityBar
                side="right"
                activePanel={shownRightPanel}
                preview={previewShown && previewPanel ? previewPanel.id : null}
                onChangePanel={onChangeRightPanel}
                isPanelOpen={rightPanelShown}
                hasActiveContext={hasActiveContext}
                activeProjectPath={activeProjectPath}
                onPeekIntent={(panel) => peek.intent('right', panel)}
                onPeekIntentCancel={peek.cancelIntent}
              />
            ) : null
          }
        />
      </Group>
    </div>
  );
}
