/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The mark a workspace folder draws wherever it is named: its custom image when
 * it has one, otherwise the project's picked glyph painted with the folder's
 * accent.
 *
 * The composer's folder trigger and the desktop session title bar name the same
 * workspace, so they share this instead of each deciding how a folder looks.
 */

import { getProjectIcon } from '@/shared/lib/workspace/project-icon';
import { projectAccentStyle } from '@/shared/lib/workspace/project-accent';
import type { WorkspaceFolderData } from '@/shared/types';

export function WorkspaceMark({
  folder,
  size,
  className = 'text-ink/70',
}: {
  folder?: WorkspaceFolderData | null;
  size: number;
  /** Extra classes for the glyph; an image carries its own size. */
  className?: string;
}) {
  if (folder?.customIconUrl) {
    return (
      <img
        src={folder.customIconUrl}
        alt=""
        className="shrink-0 rounded-xs object-contain"
        style={{ width: `${size}px`, height: `${size}px` }}
        referrerPolicy="no-referrer"
      />
    );
  }
  const Icon = getProjectIcon(folder?.icon);
  return (
    <Icon
      size={size}
      className={`project-accent-mark shrink-0 ${className}`}
      style={projectAccentStyle(folder?.accentColor) as unknown as Record<string, string>}
    />
  );
}
