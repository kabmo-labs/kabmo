/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The filename a download response advertises.
 *
 * The header is latin-1 and the name becomes a path component on every shell:
 * a non-ASCII byte or a quote corrupts the header, and a separator or Windows
 * reserved character is refused or silently rewritten by a host's file system.
 * One rule here keeps every download route (the raw file, a staged buffer, the
 * pairing image, the session exports) from drifting into its own sanitizer.
 */

const INVALID_FILE_NAME_CHARACTERS = /[^\x20-\x7e]|[\\/:*?"<>|]/g;

/** One safe filename segment, ASCII-printable, or `fallback` when nothing survives. */
export function safeDownloadFileName(name: string, fallback = 'download'): string {
  const last = name.split(/[\\/]/).pop() ?? '';
  const cleaned = last.replace(INVALID_FILE_NAME_CHARACTERS, '_').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned;
}

/** A `Content-Disposition` value whose filename cannot break the header or escape a folder. */
export function downloadDisposition(
  name: string,
  type: 'attachment' | 'inline' = 'attachment',
): string {
  return `${type}; filename="${safeDownloadFileName(name)}"`;
}
