/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's full-screen surface tab strip.
 *
 * Both the editor and the diff draw the same list: the desktop editor column
 * already keeps files and diffs in one ordered tab set, and the phone reads the
 * same session state, so a tab opened here is the tab the other layout sees.
 * Selecting a chip swaps the overlay when the chosen tab is the other kind.
 *
 * Horizontal scroll with the active chip revealed on selection: the phone can
 * hold only a couple of chips, and a freshly opened tab lands at the right edge.
 */

import { X } from 'lucide-preact';
import { FileIcon } from '@/client/components/common/file-icon';
import { GitCompare } from 'lucide-preact';
import type { TargetedKeyboardEvent } from 'preact';
import { useTabReveal } from '@/client/hooks/editor/use-tab-reveal';
import type { OpenedFile } from '@kabmo-labs/kabmo-app-contracts/fs';

/** The tab list and actions a full-screen surface hands to its strip. */
export interface MobileSurfaceTabsData {
  files: readonly OpenedFile[];
  missingIds: ReadonlySet<number | string>;
  onSelect: (id: number | string) => void;
  onClose: (id: number | string) => void;
}

interface MobileSurfaceTabsProps extends MobileSurfaceTabsData {
  activeId: number | string;
}

function tabTitle(file: OpenedFile, missing: boolean): string {
  if (!file.path) return file.name;
  return missing ? `${file.path} (file no longer exists)` : file.path;
}

export function MobileSurfaceTabs({
  files,
  activeId,
  missingIds,
  onSelect,
  onClose,
}: MobileSurfaceTabsProps) {
  const stripRef = useTabReveal(activeId, files);
  if (files.length === 0) return null;

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>) => {
    const current = (event.target as HTMLElement | null)?.closest<HTMLElement>('[role="tab"]');
    if (!current) return;
    const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
    const index = tabs.indexOf(current);
    if (index === -1) return;
    const count = files.length;
    let nextIndex = -1;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + count) % count;
    else if (event.key === 'ArrowRight') nextIndex = (index + 1) % count;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = count - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = files[nextIndex];
    if (!next) return;
    onSelect(next.id);
    tabs[nextIndex]?.focus();
  };

  return (
    <div
      ref={stripRef}
      data-mobile-surface-tabs=""
      role="tablist"
      aria-label="Open tabs"
      onKeyDown={onKeyDown}
      className="flex h-11 flex-none items-stretch gap-1 overflow-x-auto no-scrollbar border-b border-ink/10 bg-canvas px-2 select-none"
    >
      {files.map((file) => {
        const active = file.id === activeId;
        const missing = missingIds.has(file.id);
        const title = tabTitle(file, missing);
        const nameClass = missing ? 'text-error-text line-through' : '';
        return (
          <div
            key={String(file.id)}
            role="presentation"
            data-editor-tab={String(file.id)}
            className={`flex h-full flex-none items-center rounded-lg transition-colors ${
              active ? 'bg-ink text-canvas' : 'bg-ink/[0.04] text-ink/70'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              data-mobile-surface-tab={String(file.id)}
              title={title}
              onClick={() => onSelect(file.id)}
              className={`tap-chip flex h-full min-w-0 max-w-[160px] cursor-pointer items-center gap-1.5 rounded-l-lg pl-2.5 pr-1 text-left text-xs font-mono transition-colors ${
                active ? 'text-canvas' : 'hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {file.isDiff ? (
                <GitCompare
                  size={14}
                  className={`flex-none ${active ? 'text-canvas' : 'text-info-text'}`}
                />
              ) : (
                <FileIcon
                  name={file.name}
                  size={14}
                  className={`flex-none${missing ? ' text-error-text' : ''}`}
                />
              )}
              <span className={`truncate ${nameClass}`}>{file.name}</span>
            </button>
            <button
              type="button"
              aria-label={`Close ${file.name}`}
              title={missing ? `Close ${file.name} (file no longer exists)` : `Close ${file.name}`}
              onClick={() => onClose(file.id)}
              className={`tap-chip flex h-full w-9 cursor-pointer items-center justify-center rounded-r-lg transition-colors ${
                active
                  ? 'text-canvas/70 hover:bg-canvas/10 hover:text-canvas'
                  : 'text-ink/40 hover:bg-ink/10 hover:text-ink'
              }`}
            >
              <X size={14} strokeWidth={2} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
