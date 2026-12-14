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

import { GitCompare, X } from 'lucide-preact';
import { FileIcon } from '@/client/components/common/file-icon';
import type { TargetedKeyboardEvent } from 'preact';
import { useTabReveal } from '@/client/hooks/editor/use-tab-reveal';
import { CONTROL_BOX } from '@/client/lib/ui/control-plate';
import { phoneRowStyle } from '@/client/lib/ui/phone-row';
import { getGitStatusInfo } from '@/shared/lib/fs/git-status';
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
  /** Close the full-screen surface; the tab list stays open for the next visit. */
  onCloseSurface?: () => void;
  closeLabel?: string;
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
  onCloseSurface,
  closeLabel = 'Close',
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
      data-mobile-surface-tabs=""
      role="tablist"
      aria-label="Open tabs"
      onKeyDown={onKeyDown}
      className="relative flex flex-none items-stretch gap-0.5 bg-canvas/60 select-none titlebar-drag-region"
      style={{
        ...phoneRowStyle(),
        height:
          'var(--mobile-editor-header-height, calc(3.5rem + env(safe-area-inset-top, 0px)))',
        paddingTop: 'var(--mobile-editor-header-padding-top, env(safe-area-inset-top, 0px))',
      }}
    >
      <span
        aria-hidden="true"
        data-mobile-surface-tabs-rule=""
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-ink/10"
      />
      <div
        ref={stripRef}
        className="relative z-10 flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto no-scrollbar"
      >
        {files.map((file) => {
          const active = file.id === activeId;
          const missing = missingIds.has(file.id);
          const title = tabTitle(file, missing);
          const nameClass = missing ? 'text-error-text line-through' : '';
          const statusInfo = file.isDiff
            ? getGitStatusInfo(file.diffStatus || 'M', Boolean(file.diffStaged))
            : null;
          return (
            <div
              key={String(file.id)}
              role="presentation"
              data-editor-tab={String(file.id)}
              className="group relative flex flex-none items-stretch pt-0.5 titlebar-no-drag"
            >
              {!active ? (
                <span
                  aria-hidden="true"
                  data-mobile-tab-hover=""
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--theme-ink) 5%, color-mix(in srgb, var(--theme-canvas) 60%, var(--theme-paper)))',
                    borderTopLeftRadius: '8px',
                    borderTopRightRadius: '8px',
                  }}
                  className="absolute inset-x-0 top-0.5 bottom-0 rounded-t-md opacity-0 transition-opacity group-hover:opacity-100"
                />
              ) : null}
              <div
                style={
                  active
                    ? { borderTopLeftRadius: '8px', borderTopRightRadius: '8px' }
                    : undefined
                }
                className={`relative flex h-full min-w-[80px] max-w-[170px] flex-none items-center transition-colors ${
                  active
                    ? 'rounded-t-md border-x border-t border-ink/20 bg-paper text-ink'
                    : 'text-ink/60 hover:text-ink'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  aria-label={file.name}
                  data-mobile-surface-tab={String(file.id)}
                  title={title}
                  onClick={() => onSelect(file.id)}
                  className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 py-1 pl-2 pr-8 text-left"
                >
                  {file.isDiff ? (
                    <GitCompare size={14} className="flex-none text-info-text" />
                  ) : (
                    <FileIcon
                      name={file.name}
                      size={14}
                      className={`flex-none${missing ? ' text-error-text' : ''}`}
                    />
                  )}
                  <span className={`min-w-0 flex-1 truncate text-[11px] font-medium ${nameClass}`}>
                    {file.name}
                  </span>
                  {statusInfo && (
                    <span
                      title={statusInfo.label}
                      className={`flex-none rounded px-1 text-[10px] font-mono font-bold ${statusInfo.badgeBgClass}`}
                    >
                      {statusInfo.charStatus}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`Close ${file.name}`}
                  title={missing ? `Close ${file.name} (file no longer exists)` : `Close ${file.name}`}
                  onClick={() => onClose(file.id)}
                  className={`absolute top-1/2 right-0.5 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded transition-colors hover:bg-ink/10 hover:text-ink ${
                    active ? 'text-ink/45' : 'text-ink/30'
                  }`}
                >
                  <X size={11} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {onCloseSurface ? (
        <div className="relative z-10 flex flex-none items-center self-center pl-1 titlebar-no-drag">
          <button
            type="button"
            onClick={onCloseSurface}
            title={closeLabel}
            aria-label={closeLabel}
            className={`${CONTROL_BOX.mobile} flex-none cursor-pointer rounded-lg text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink`}
          >
            <X size={20} strokeWidth={1.8} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
