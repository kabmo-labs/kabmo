import { DiffPanel } from '@/client/components/workspace/diff-panel';
import {
  MobileSurfaceTabs,
  type MobileSurfaceTabsData,
} from '@/client/components/mobile/mobile-right-sidebar/Tabs';
import { diffTabId, journalDiffTabId } from '@/shared/lib/workspace/file-tab-id';
import type { OpenedFile } from '@kabmo-labs/kabmo-app-contracts/fs';

interface MobileFullDiffProps {
  file: OpenedFile;
  tabs: MobileSurfaceTabsData;
  onClose: () => void;
  onFileSaved?: () => void;
}

/**
 * Phone-sized diff view: the desktop `DiffPanel` in a full-screen overlay under
 * the shared tab strip, matching the desktop pane's row order.
 *
 * Reusing the panel is what gives mobile stage/unstage, discard, split view,
 * whitespace filtering and copy-diff — the phone only supplies the tab strip, so
 * the two layouts cannot drift apart.
 */
export function MobileFullDiff({ file, tabs, onClose, onFileSaved }: MobileFullDiffProps) {
  const isStaged = Boolean(file.diffStaged);
  const status = file.diffStatus || 'M';
  const journal = file.diffSource === 'journal' ? file.journalDiff : undefined;

  return (
    <div data-mobile-diff="" className="fixed inset-x-0 top-0 h-dvh z-[60] bg-paper flex flex-col">
      <MobileSurfaceTabs
        files={tabs.files}
        activeId={file.id}
        missingIds={tabs.missingIds}
        onSelect={tabs.onSelect}
        onClose={tabs.onClose}
        onCloseSurface={onClose}
        closeLabel="Close diff"
      />

      <div className="flex-1 min-h-0">
        <DiffPanel
          className="h-full"
          // A full-screen phone overlay has no chat column or sidebar beside
          // it, so the width modes would widen into nothing.
          viewModeButtons={false}
          filePath={file.path}
          status={status}
          isStaged={isStaged}
          root={file.root}
          repo={file.repo || '.'}
          journalDiff={journal}
          readOnly={Boolean(journal)}
          onFileSaved={onFileSaved}
          // The same id a desktop diff tab uses for this path+staged pair, so a
          // diff read on the phone and one read on the desktop share an offset.
          tabKey={journal
            ? journalDiffTabId(journal.path, journal.from, journal.to)
            : diffTabId(file.path, isStaged)}
        />
      </div>
    </div>
  );
}
