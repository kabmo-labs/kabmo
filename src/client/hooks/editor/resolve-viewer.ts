/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Resolving a tab's viewer and its bytes.
 *
 * Split from `useFileEditor` for the file ceiling, and it earns the boundary:
 * this is pure derivation from the target, with three rules that each fail
 * silently when wrong and are therefore worth reading in one place.
 *
 * 1. **The viewer comes from the PATH alone.** The pane, the toolbar and the
 *    phone's editor all call `viewerKindFor` on the same string, so they cannot
 *    disagree about which file has a rendered form.
 * 2. **A handle-backed tab has no server path.** Its `path` is only a display
 *    name (see `file-handlers`), so a `/api/fs/raw` URL built from it would
 *    fetch an unrelated file. Its bytes come from the live handle instead.
 * 3. **An image keeps its own URL field** because the image viewer and the
 *    transfer path read `imageUrl`; every other byte viewer takes the source
 *    object.
 */

import { getImageMimeType } from '@kabmo-labs/kabmo-fs/media/mime';
import { BINARY_VIEWERS, viewerKindFor, type ViewerKind } from '@/shared/lib/fs/document-kind';
import { buildFsRawUrl } from '@kabmo-labs/kabmo-fs/media/paths';
import { byteSourceFor, type ByteSource } from '@/client/components/workspace/editor/viewers/bytes';

/** The minimal target shape this needs — `useFileEditor`'s own target satisfies it. */
export interface ViewerTarget {
  path?: string;
  content?: string;
  root?: string;
  repo?: string;
  handleId?: string;
}

export interface ResolvedViewer {
  viewerKind: ViewerKind;
  isBinaryViewer: boolean;
  isImage: boolean;
  /** Raw-byte URL of the active image (cache-busted per activation), else null. */
  imageUrl: string | null;
  byteSource: ByteSource;
  /**
   * Raw URL of any server-backed tab, even one whose kind has no viewer (an
   * APK, a ZIP, a file past its read ceiling). The Download control needs it:
   * an unsupported tab has no text buffer, so staging that buffer would save a
   * zero-byte file instead of the file's bytes.
   */
  rawUrl: string | null;
}

export function resolveViewer(
  target: ViewerTarget | null,
  revision: number,
  imageGeneration: number,
): ResolvedViewer {
  const viewerKind = target ? viewerKindFor(target.path ?? '') : 'code';
  const isBinaryViewer = BINARY_VIEWERS[viewerKind] === true;

  // Rule 2: a handle id means the file has no path the server can reach.
  const hasServerPath = Boolean(target?.path) && !target?.handleId;
  const imageTarget =
    hasServerPath && target?.content === undefined && getImageMimeType(target?.path) ? (target!.path as string) : null;
  const isImage = imageTarget !== null;

  const fileRawUrl =
    target && hasServerPath && target.content === undefined
      ? buildFsRawUrl({ path: target.path as string, root: target.root, repo: target.repo })
      : null;
  const rawUrl = !isImage && isBinaryViewer ? fileRawUrl : null;

  const byteSource = byteSourceFor({
    path: target?.path,
    handleId: target?.handleId,
    // An image's URL is cache-busted per ACTIVATION and per revision: the
    // browser keys a decoded picture on the URL alone, so `no-store` does not
    // stop it reusing the old frame after the same URL is requested again
    // (measured in Chromium, while WebKit re-fetched). `revision` is the manual
    // Reload lever; `imageGeneration` changes every time this file becomes the
    // active tab, so re-opening or switching back to it cannot inherit the old
    // picture. The other byte viewers key their re-read on `revision` directly.
    rawUrl: imageTarget
      ? `${buildFsRawUrl({ path: imageTarget, root: target?.root, repo: target?.repo })}&v=${revision}.${imageGeneration}`
      : rawUrl,
  });

  return {
    viewerKind,
    isBinaryViewer,
    isImage,
    // Rule 3: an image keeps its own URL field.
    imageUrl: isImage ? byteSource.url : null,
    byteSource,
    rawUrl: fileRawUrl,
  };
}
