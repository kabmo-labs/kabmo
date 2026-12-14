import { ArrowLeft } from 'lucide-preact';
import { FileIcon } from '@/client/components/common/file-icon';
import { DiffPanel } from '@/client/components/workspace/diff-panel';
import {
  MobileSurfaceTabs,
  type MobileSurfaceTabsData,
} from '@/client/components/mobile/mobile-right-sidebar/Tabs';
import { getGitStatusInfo } from '@/shared/lib/fs/git-status';
import { diffTabId, journalDiffTabId } from '@/shared/lib/workspace/file-tab-id';
import { phoneRowStyle } from '@/client/lib/ui/phone-row';
import type { OpenedFile } from '@kabmo-labs/kabmo-app-contracts/fs';

interface MobileFullDiffProps {
  file: OpenedFile;
  tabs: MobileSurfaceTabsData;
  onClose: () => void;
  onFileSaved?: () => void;
}

/**
 * Phone-sized diff view: the desktop `DiffPanel` in a full-screen overlay with
 * the chrome a phone needs (back button, file identity, status badge).
 *
 * Reusing the panel is what gives mobile stage/unstage, discard, split view,
 * whitespace filtering and copy-diff — the phone only supplies the header, so
 * the two layouts cannot drift apart.
 */
export function MobileFullDiff({ file, tabs, onClose, onFileSaved }: MobileFullDiffProps) {
  const fileName = file.path.split('/').pop() || file.path;
  const isStaged = Boolean(file.diffStaged);
  const status = file.diffStatus || 'M';
  const statusInfo = getGitStatusInfo(status, isStaged);
  const journal = file.diffSource === 'journal' ? file.journalDiff : undefined;

  return (
    <div data-mobile-diff="" className="fixed inset-x-0 top-0 h-dvh z-[60] bg-paper flex flex-col">
      <header
        data-mobile-diff-header=""
        className="bg-canvas border-b border-ink/10 flex items-center justify-between px-3 flex-shrink-0"
        style={{
          ...phoneRowStyle(),
          // Same rule as the editor header: the floating card owns the notch.
          height:
            'var(--mobile-editor-header-height, calc(3.5rem + env(safe-area-inset-top, 0px)))',
          paddingTop: 'var(--mobile-editor-header-padding-top, env(safe-area-inset-top, 0px))',
        }}
      >
        <div className="flex items-center space-x-2 min-w-0 pr-2">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 -ml-1 rounded-lg hover:bg-ink/5 active:bg-ink/10 text-ink transition-colors flex-shrink-0"
            title="Back"
            aria-label="Close diff"
          >
            <ArrowLeft size={18} strokeWidth={1.9} />
          </button>

          <FileIcon name={fileName} size={14} className="flex-shrink-0" />
          <span className="font-mono text-xs text-ink font-medium truncate" title={file.path}>
            {fileName}
          </span>
        </div>

        <span
          className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border flex-shrink-0 ${statusInfo.badgeBgClass}`}
        >
          {statusInfo.charStatus} {statusInfo.label}
        </span>
      </header>

      <MobileSurfaceTabs
        files={tabs.files}
        activeId={file.id}
        missingIds={tabs.missingIds}
        onSelect={tabs.onSelect}
        onClose={tabs.onClose}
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
