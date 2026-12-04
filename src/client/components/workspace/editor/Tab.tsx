/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One file tab in the editor column's strip.
 *
 * Drawn in the PANEL TABS language: a 28px chip centred in the 40px chrome row,
 * the active chip on the body's paper surface with a top/side hairline and no
 * bottom edge, and a paper neck carrying that surface to the row's floor. The
 * inactive chip is the strip's tint with a hover plate that reaches the same
 * floor, so moving between tabs does not change the drawn height.
 *
 * Kept out of `Tabs.tsx` (which owns selection, overflow and the context menu):
 * the tab is the one piece with file-specific decoration (diff badge, missing
 * file, dirty dot), and the panel chip store cannot express those.
 */

import type { TargetedMouseEvent } from 'preact';
import { FileIcon } from '@/client/components/common/file-icon';
import { GitCompare, X } from 'lucide-preact';
import { getGitStatusInfo } from '@/shared/lib/fs/git-status';
import type { OpenedFile } from '@kabmo-labs/kabmo-app-contracts/fs';

interface EditorTabProps {
  file: OpenedFile;
  isActive: boolean;
  dirty: boolean;
  missing: boolean;
  onSelect: () => void;
  onContextMenu: (event: TargetedMouseEvent<HTMLElement>) => void;
  onClose: () => void;
}

export function EditorTab({
  file,
  isActive,
  dirty,
  missing,
  onSelect,
  onContextMenu,
  onClose,
}: EditorTabProps) {
  const statusInfo = file.isDiff ? getGitStatusInfo(file.diffStatus || 'M', file.diffStaged) : null;
  return (
    <div
      onClick={onSelect}
      onContextMenu={onContextMenu}
      title={missing ? `${file.path} — file no longer exists` : file.path}
      className="group relative flex h-full flex-none items-center"
    >
      {/* ONE hover plate, spanning the chip's top to the row's floor (34px, the
          active tab's silhouette) and drawn BEHIND the chip. The old chip tint
          plus a tail was two boxes, so the junction showed a patahan; the old
          tail also let the strip's hairline show through when translucent. */}
      {!isActive ? (
        <span
          aria-hidden="true"
          data-editor-tab-hover=""
          style={{
            top: 6,
            bottom: 0,
            backgroundColor:
              'color-mix(in srgb, var(--theme-ink) 15%, var(--theme-canvas))',
          }}
          className="absolute inset-x-0 rounded-t-md opacity-0 transition-opacity group-hover:opacity-100"
        />
      ) : null}
      <div
        className={`relative flex h-7 min-w-[120px] max-w-[210px] flex-none cursor-pointer items-center gap-1.5 rounded-md px-3 transition-colors ${
          isActive
            ? 'rounded-t-md border-x border-t border-ink/10 bg-paper text-ink'
            : 'text-ink/60 hover:text-ink'
        }`}
      >
        {file.isDiff ? (
          <GitCompare size={14} className="text-info-text flex-shrink-0" />
        ) : (
          <FileIcon
            name={file.name}
            size={14}
            className={`flex-shrink-0${isActive || missing ? '' : ' opacity-60'}${missing ? ' text-error-text' : ''}`}
          />
        )}
        {/* A deleted file keeps its tab (the buffer is still on screen),
            but the tab must SAY so: the name goes red and struck through,
            the one convention that reads as "this is gone" at a glance. */}
        <span className={`text-xs font-mono truncate flex-1${missing ? ' text-error-text line-through' : ''}`}>{file.name}</span>
        {statusInfo && (
          <span className={`px-1 text-[10px] font-mono font-bold rounded ${statusInfo.badgeBgClass}`}>
            {statusInfo.charStatus}
          </span>
        )}
        <TabCloseButton dirty={dirty} active={isActive} label={`Close ${file.name}`} onClose={onClose} />
      </div>
      {/* The chip is 28px, centred on the row; the neck is a sibling so it can
          span the tab's full border-box width and land exactly on the row floor
          (32..40), covering the strip's hairline and joining the paper toolbar
          below. No bottom border: the tab opens into the column. */}
      {isActive ? (
        <span
          aria-hidden="true"
          data-editor-tab-neck=""
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2 border-x border-ink/10 bg-paper"
        />
      ) : null}
    </div>
  );
}

/**
 * A tab's trailing control: a dot while the tab is dirty, the `×` otherwise.
 *
 * One control, two meanings, because a dirty tab's primary action is still
 * "close" — the dot says what closing would cost, and the pointer reveals the
 * affordance. Two controls side by side would narrow the file name on every tab
 * for a mark most tabs never show.
 *
 * The dot is a `<span>`, not an icon: it is drawn with `rounded-full bg-current`
 * so it inherits the tab's own ink (active vs inactive) with no second colour.
 */
export function TabCloseButton({
  dirty,
  active,
  label,
  onClose,
}: {
  dirty: boolean;
  active: boolean;
  label: string;
  onClose: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={-1}
      aria-label={label}
      title={dirty ? `${label} — unsaved changes` : label}
      className={`p-0.5 rounded hover:bg-ink/10 touch-visible ${active || dirty ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
      onClick={(event) => {
        // The row itself selects the tab; a close must not also open it.
        event.stopPropagation();
        onClose();
      }}
    >
      {dirty ? (
        <span
          className="block w-2 h-2 rounded-full bg-current mx-0.5"
          data-tab-dirty=""
          // The dot is decoration over a control that already names the state in
          // its title and aria-label.
          aria-hidden="true"
        />
      ) : (
        <X size={12} />
      )}
    </div>
  );
}
