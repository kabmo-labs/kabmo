/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Getting bytes *out* of an editor tab: copy to the clipboard and download.
 *
 * Split from `useFileEditor` because the paths genuinely differ by kind, and
 * the difference is not cosmetic — it decides WHERE the bytes come from:
 *
 * - text is copied from the in-memory buffer and downloaded by staging that
 *   buffer through the server, because native shells cannot download a Blob;
 * - an image is copied as a picture and downloaded from its server URL (or its
 *   live handle, for a dropped file);
 * - every other byte viewer (PDF, DOCX, workbook) has NO text buffer at all —
 *   the read is skipped — so a server-backed viewer downloads its raw URL and a
 *   handle/device-backed one stages the bytes it reads;
 * - a server-backed tab the editor cannot open (APK, ZIP, oversized file) has
 *   an empty buffer too, so it downloads the file's raw URL instead of staging
 *   that empty buffer as a zero-byte file.
 */

import { useCallback, useState } from 'preact/hooks';
import { copyImageToClipboard, downloadUrl } from '@/client/hooks/editor/file-actions';
import { stageDownload } from '@/client/lib/browser/download';
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';

interface FileTransferTarget {
  name: string;
  path?: string;
}

interface UseFileTransferOptions {
  /** The active file, or null when the surface has no tab. */
  target: FileTransferTarget | null;
  /** Current text buffer for `target`; ignored for byte viewers. */
  content: string;
  /**
   * Disk form of `content` (the file's own line endings), or null when the tab
   * has no usable text buffer (a refused/oversized read, or a load in flight).
   */
  downloadContent: string | null;
  /** Raw-byte URL of the active image, else null. */
  imageUrl: string | null;
  /**
   * Raw URL of the active server-backed file, for downloads that cannot use a
   * text buffer. Null for a handle/device-backed or inline tab.
   */
  rawUrl?: string | null;
  /** MIME type used for the text Blob. */
  downloadMimeType: string;
  /**
   * Where a byte viewer's bytes come from. Used by download when there is no
   * text buffer (and by an image whose bytes are handle-backed, where
   * `imageUrl` is null).
   */
  byteSource?: ByteSource;
  /** True for a byte viewer, whose download must not use the (empty) buffer. */
  byteViewer?: boolean;
  /** Report a failed download instead of dropping the rejection. */
  onDownloadError?: (message: string) => void;
}

export interface UseFileTransferResult {
  /** True for the 1.5s after a successful copy, so the button can confirm it. */
  copied: boolean;
  copy: () => void;
  download: () => void;
}

export function useFileTransfer({
  target,
  content,
  downloadContent,
  imageUrl,
  rawUrl,
  downloadMimeType,
  byteSource,
  byteViewer = false,
  onDownloadError,
}: UseFileTransferOptions): UseFileTransferResult {
  const [copied, setCopied] = useState(false);

  /** Confirmation flash shared by both copy paths. */
  const flashCopied = useCallback(() => {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }, []);

  const copy = useCallback(() => {
    if (!target) return;
    // An image goes to the clipboard as a picture. A handle-backed image has no
    // URL until its bytes are read, so it is not offered for copy — the toolbar
    // disables Copy for a byte viewer whose source is not URL-backed.
    if (imageUrl) {
      void copyImageToClipboard(imageUrl).then(flashCopied).catch(() => {});
      return;
    }
    // A non-image byte viewer (PDF, DOCX, workbook) has no text and no picture
    // form: there is nothing to copy, and copying the empty buffer would put an
    // empty string on the clipboard while the button flashed "Copied".
    if (byteViewer) return;
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(content).then(flashCopied).catch(() => {});
  }, [target, content, imageUrl, byteViewer, flashCopied]);

  const download = useCallback(() => {
    if (!target) return;
    const fail = (error: unknown) => {
      onDownloadError?.(error instanceof Error ? error.message : String(error));
    };
    // An image's bytes are fetched at download time, so a large picture costs
    // nothing while its tab merely sits open.
    if (imageUrl) {
      void downloadUrl(imageUrl, target.name).catch(fail);
      return;
    }
    // A server-backed byte viewer downloads its own raw URL, with the same
    // validation as an image; only a handle/device file needs its bytes staged.
    if (byteViewer) {
      if (byteSource?.url) {
        void downloadUrl(byteSource.url, target.name).catch(fail);
        return;
      }
      const load = byteSource?.loadBytes;
      if (!load) {
        fail('This file has no readable source.');
        return;
      }
      const mimeType = byteSource?.mimeType;
      void load()
        .then((bytes) =>
          stageDownload(mimeType ? new Blob([bytes], { type: mimeType }) : new Blob([bytes]), target.name),
        )
        .catch(fail);
      return;
    }
    // A server-backed file without a usable text buffer (an unsupported binary,
    // a file past the read ceiling) downloads its raw bytes; staging the empty
    // buffer would save a zero-byte file.
    if (downloadContent !== null) {
      // Text is the in-memory buffer (it may be unsaved), so the bytes travel
      // to the server and the download is the returned HTTP URL.
      void stageDownload(new Blob([downloadContent], { type: downloadMimeType }), target.name).catch(fail);
      return;
    }
    if (rawUrl) {
      void downloadUrl(rawUrl, target.name).catch(fail);
      return;
    }
    fail('This file has no readable source.');
  }, [target, downloadContent, downloadMimeType, imageUrl, rawUrl, byteViewer, byteSource, onDownloadError]);

  return { copied, copy, download };
}
