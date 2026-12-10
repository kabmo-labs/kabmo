/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Display and ordering rules for a remote listing.
 *
 * Directories first is not cosmetic: the listing is also the navigation, and a
 * sort that mixes `src/` among 400 files makes the tree unreadable. The
 * comparator is total (name breaks every tie) so two rows never swap places
 * between renders.
 */

import type { FsEntry } from './protocol';

export type SortKey = 'name' | 'size' | 'mtime';
export type SortDirection = 'asc' | 'desc';

export function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size < 0) return '';
  if (size < 1024) return `${size} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = size / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

export function formatMtime(mtimeMs: number | null): string {
  if (mtimeMs === null || !Number.isFinite(mtimeMs)) return '';
  const date = new Date(mtimeMs);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function kindRank(entry: FsEntry): number {
  if (entry.kind === 'dir') return 0;
  if (entry.kind === 'link') return 2;
  return 1;
}

function compare(a: FsEntry, b: FsEntry, key: SortKey): number {
  if (key === 'size') {
    if (a.size !== b.size) return a.size - b.size;
  } else if (key === 'mtime') {
    const left = a.mtimeMs ?? 0;
    const right = b.mtimeMs ?? 0;
    if (left !== right) return left - right;
  }
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Sort a listing: directories, then files, then links; each group ordered by
 * the chosen key. `direction` flips the chosen key but never the group order —
 * a descending size sort that buries every folder is not a size sort a reader
 * wants.
 */
export function sortEntries(entries: readonly FsEntry[], key: SortKey, direction: SortDirection): FsEntry[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    const rank = kindRank(a) - kindRank(b);
    if (rank !== 0) return rank;
    const byKey = compare(a, b, key);
    return byKey === 0 ? a.name.localeCompare(b.name) : byKey * sign;
  });
}

export function matchesFilter(name: string, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  return needle === '' || name.toLocaleLowerCase().includes(needle);
}

/** `1 file`, `2 folders`, `3 items` — the listing's own count row. */
export function countLabel(total: number): string {
  return total === 1 ? '1 item' : `${total} items`;
}

/** The short label for a tab: the file name, or the mount for the root. */
export function tabTitle(relative: string, fallback: string): string {
  const name = relative.slice(relative.lastIndexOf('/') + 1);
  return name === '' ? fallback : name;
}
