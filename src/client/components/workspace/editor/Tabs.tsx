import { useEffect, useRef, useState } from 'preact/hooks';
import { FileIcon } from '@/client/components/common/file-icon';
import { ChevronDown, GitCompare, PanelLeft } from 'lucide-preact';
import { withChord } from '@/client/lib/ui/with-chord';
import { useDirtyTabs } from '@/client/lib/editor-dirty-tabs';
import { TabContextMenu } from '@/client/components/workspace/editor/TabContextMenu';
import { buildTabMenuRows, type TabMenuAction } from '@/client/lib/editor/tab-menu';
import { splitCandidate } from '@/shared/lib/workspace/split-editor';
import { PanelRight } from 'lucide-preact';
import { EditorHideButton } from '@/client/components/workspace/editor/EditorHideButton';
import { useOnClickOutside } from '@/client/hooks/ui/on-click-outside';
import { CONTROL_ROW_HEIGHT } from '@/client/lib/ui/control-plate';
import { EditorTab, TabCloseButton } from '@/client/components/workspace/editor/Tab';
import { useTabReveal } from '@/client/hooks/editor/use-tab-reveal';
import type { OpenedFile } from '@kabmo-labs/kabmo-app-contracts/fs';

interface EditorTabsProps {
  openedFiles: OpenedFile[];
  activeFileId: number | string | null;
  onSelectFile: (id: number | string) => void;
  onCloseFile: (id: number | string) => void;
  /** Tab ids whose file no longer exists on disk (see `useMissingFiles`). */
  missingIds?: ReadonlySet<number | string>;
  /**
   * The tab menu's non-close actions.
   *
   * Kept as callbacks rather than done here: copying a path and revealing a file both
   * need the workspace scope, which the strip does not have.
   */
  onCopyPath?: (tab: OpenedFile) => void;
  onRevealInFiles?: (tab: OpenedFile) => void;
  /** Restore the most recently closed tab; returns false with an empty stack. */
  onReopenClosed?: () => boolean;
  /** How many tabs can still be reopened, so the menu row can be absent when none can. */
  reopenableCount?: () => number;
  /** Split the column to this tab, or change which tab the right pane shows. */
  onSplitTo?: (id: number | string) => void;
  /** Collapse the split. The tabs stay open — a split is a view. */
  onUnsplit?: () => void;
  /** The tab the right pane shows, so `Split right` can be absent for it. */
  splitRightFileId?: number | string | null;
  /**
   * Put the editor column away. Drawn at the strip's trailing corner — the
   * switch for a panel belongs on the panel, not in the top navbar.
   */
  onHide?: () => void;
  /**
   * Bring the sidebar back, drawn as the strip's leading control. Only full
   * view passes it: that mode collapses the chat column, and the session title
   * bar (the usual way back) goes with it.
   */
  onExpandSidebar?: () => void;
}

export function EditorTabs({
  openedFiles,
  activeFileId,
  onSelectFile,
  onCloseFile,
  missingIds,
  onCopyPath,
  onRevealInFiles,
  onReopenClosed,
  reopenableCount,
  onSplitTo,
  onUnsplit,
  splitRightFileId = null,
  onHide,
  onExpandSidebar,
}: EditorTabsProps) {
  // Which tabs hold edits that are not on disk. The dot replaces the close `×`
  // while the tab is dirty — the VS Code convention, and the reason it costs no
  // extra column: a second mark beside the × would narrow the name on every tab.
  const dirtyIds = useDirtyTabs();
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  // The scrolling viewport that actually holds the chips — NOT the row.
  const stripRef = useTabReveal(activeFileId, openedFiles);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [maxVisibleTabs, setMaxVisibleTabs] = useState(5);
  const [showDropdown, setShowDropdown] = useState(false);
  /** The tab the context menu was opened on, with its viewport position. */
  const [menu, setMenu] = useState<{ tab: OpenedFile; x: number; y: number } | null>(null);

  useOnClickOutside(dropdownRef, () => setShowDropdown(false));

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const width = entry.contentRect.width;
        // Average tab width ~ 150px, dropdown button ~ 40px
        const max = Math.max(1, Math.floor((width - 60) / 150));
        setMaxVisibleTabs(max);
      }
    });
    if (tabsContainerRef.current) {
      observer.observe(tabsContainerRef.current);
    }
    return () => observer.disconnect();
  }, []);

  const candidate = splitCandidate(activeFileId, openedFiles.map((file) => file.id));

  let visibleTabs: OpenedFile[] = [];
  let hiddenTabs: OpenedFile[] = [];

  if (openedFiles.length <= maxVisibleTabs) {
    visibleTabs = openedFiles;
  } else {
    const activeIndex = openedFiles.findIndex(f => f.id === activeFileId);
    const visibleSet = new Set<number | string>();

    if (activeIndex !== -1 && activeFileId !== null) {
      visibleSet.add(activeFileId);
    }

    for (let i = openedFiles.length - 1; i >= 0; i--) {
      if (visibleSet.size >= maxVisibleTabs) break;
      visibleSet.add(openedFiles[i].id);
    }

    visibleTabs = openedFiles.filter(f => visibleSet.has(f.id));
    hiddenTabs = openedFiles.filter(f => !visibleSet.has(f.id));
  }

  return (
    // The strip is the column's CHROME ROW: `CONTROL_ROW_HEIGHT.desktop`, the
    // same 40px as the panel strips and the `PanelHeader` beneath them. Its
    // tabs are the PANEL chip language (see `Tab.tsx`): a tinted row, a 28px
    // chip, and an active surface carried to the row's floor. The rule is an
    // inner layer, not the row's `border-b`, so the active neck can cut it.
    <div
      ref={tabsContainerRef}
      className={`${CONTROL_ROW_HEIGHT.desktop} relative flex w-full items-stretch bg-ink/10 px-1.5 select-none`}
    >
      <span
        aria-hidden="true"
        data-editor-strip-rule=""
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-ink/10"
      />
      {onExpandSidebar ? (
        <button
          type="button"
          onClick={onExpandSidebar}
          className="relative z-10 mx-1 self-center rounded p-1.5 text-ink/60 transition-colors hover:bg-ink/10 hover:text-ink"
          title={withChord('toggleSidebar', 'Expand Sidebar')}
          aria-label={withChord('toggleSidebar', 'Expand Sidebar')}
        >
          <PanelLeft size={14} />
        </button>
      ) : null}
      {/* The chips live in their OWN scrolling viewport: a strip that can only
          clip hides the tab the user just opened at the corner controls' edge.
          `no-scrollbar` keeps the row's 40px plate clean; the reveal above is
          what moves it. */}
      <div
        ref={stripRef}
        data-editor-tabs-strip=""
        className="relative z-10 flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto no-scrollbar"
      >
        {visibleTabs.map(file => (
          <EditorTab
            key={file.id}
            file={file}
            isActive={file.id === activeFileId}
            dirty={dirtyIds.has(file.id)}
            missing={Boolean(missingIds?.has(file.id))}
            onSelect={() => onSelectFile(file.id)}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu({ tab: file, x: event.clientX, y: event.clientY });
            }}
            onClose={() => onCloseFile(file.id)}
          />
        ))}
      </div>

      {menu ? (
        <TabContextMenu
          x={menu.x}
          y={menu.y}
          rows={buildTabMenuRows({
            tab: menu.tab,
            openedFiles,
            dirtyIds,
            reopenable: reopenableCount?.() ?? 0,
            activeFileId,
            splitRightFileId,
          })}
          onAction={(action: TabMenuAction) => {
            const tab = menu.tab;
            switch (action) {
              case 'close':
                onCloseFile(tab.id);
                return;
              case 'close-others':
                // Newest-first so the ACTIVE tab survives as the last one standing:
                // closing others one by one leaves whichever id is not closed, and
                // `onCloseFile` re-targets the active tab on every call.
                for (const file of [...openedFiles].reverse()) {
                  if (file.id !== tab.id) onCloseFile(file.id);
                }
                onSelectFile(tab.id);
                return;
              case 'close-all':
                for (const file of [...openedFiles].reverse()) onCloseFile(file.id);
                return;
              case 'close-saved':
                // The dirty ones stay — the only reading that cannot lose an edit.
                for (const file of [...openedFiles].reverse()) {
                  if (!dirtyIds.has(file.id)) onCloseFile(file.id);
                }
                return;
              case 'copy-path':
                onCopyPath?.(tab);
                return;
              case 'reveal-in-files':
                onRevealInFiles?.(tab);
                return;
              case 'reopen-closed':
                onReopenClosed?.();
                return;
              case 'split-right':
                onSplitTo?.(tab.id);
                return;
              case 'unsplit':
                onUnsplit?.();
                return;
            }
          }}
          onClose={() => setMenu(null)}
        />
      ) : null}

      {/* The split control. It is NOT inside the overflow conditional: the strip folds every
          non-active tab at panel width, so a split reachable only by right-clicking ANOTHER
          tab would be unreachable exactly when the panel is narrow. It splits to the newest
          other tab, which is the one the user just opened. */}
      <div className="relative z-10 ml-auto flex flex-none items-center gap-0.5 self-center">
        <button
          type="button"
          onClick={() => (splitRightFileId !== null ? onUnsplit?.() : onSplitTo?.(candidate as number | string))}
          disabled={splitRightFileId === null && candidate === null}
          aria-pressed={splitRightFileId !== null}
          aria-label="Split editor"
          title={
            splitRightFileId !== null
              ? 'Close the split pane (the tab stays open)'
              : candidate === null
                ? 'Open another file to split the editor'
                : 'Split the editor and show the newest other file'
          }
          className={`p-1.5 mx-1 rounded transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default ${
            splitRightFileId !== null ? 'bg-ink/10 text-ink' : 'text-ink/60 hover:bg-ink/10'
          }`}
        >
          <PanelRight size={14} />
        </button>
        {onHide && <EditorHideButton onHide={onHide} />}
      </div>

      {hiddenTabs.length > 0 && (
        <div className="relative z-10 flex flex-none items-center self-center" ref={dropdownRef}>
          <button
            className={`p-1.5 mx-1 rounded hover:bg-ink/10 text-ink/60 ${showDropdown ? 'bg-ink/10 text-ink' : ''}`}
            onClick={() => setShowDropdown(!showDropdown)}
            title="More open files"
          >
            <ChevronDown size={14} />
          </button>

          {showDropdown && (
            <div className="glass-popover absolute right-0 top-full mt-1 w-52 bg-paper border border-ink/10 rounded shadow-lg z-50 py-1">
              <div className="px-3 py-1 text-[10px] uppercase font-mono text-ink/40 border-b border-ink/10 mb-1">
                Older Tabs
              </div>
              {hiddenTabs.map(file => {
                const isMissing = Boolean(missingIds?.has(file.id));
                return (
                  <div
                    key={file.id}
                    onClick={() => {
                      onSelectFile(file.id);
                      setShowDropdown(false);
                    }}
                    className="flex items-center space-x-2 px-3 py-1.5 hover:bg-ink/5 cursor-pointer group"
                  >
                    {file.isDiff ? (
                      <GitCompare size={14} className="text-info-text" />
                    ) : (
                      <FileIcon name={file.name} size={14} className={isMissing ? 'text-error-text' : 'opacity-60'} />
                    )}
                    <span className={`text-xs font-mono truncate flex-1 ${isMissing ? 'text-error-text line-through' : 'text-ink/80'}`}>{file.name}</span>
                    <TabCloseButton
                      dirty={dirtyIds.has(file.id)}
                      active={false}
                      label={`Close ${file.name}`}
                      onClose={() => {
                        onCloseFile(file.id);
                        if (hiddenTabs.length === 1) setShowDropdown(false);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
