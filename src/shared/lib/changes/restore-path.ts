/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Pure path rules for the restore planner and executor.
 *
 * Restore writes into the user's working tree, so every target must resolve
 * inside the session workspace root. These helpers stay free of `node:path`
 * (the planner is shared with the browser bundle): separators are normalized
 * to `/`, `..` segments are refused outright even when they would land back
 * inside the root, and Windows drive prefixes are preserved.
 */

/** Normalize separators and `.` segments; null when unsafe or empty. */
export function normalizeRestorePath(raw: string): string | null {
  if (!raw || raw.includes('\0')) return null;
  const slashes = raw.replace(/\\/g, '/');
  let prefix = '';
  let rest = slashes;
  const drive = /^([A-Za-z]:)(\/|$)/.exec(slashes);
  if (drive) {
    prefix = `${drive[1]}/`;
    rest = slashes.slice(drive[0].length);
  } else if (slashes.startsWith('/')) {
    prefix = '/';
    rest = slashes.slice(1);
  } else if (/^[A-Za-z]:/.test(slashes)) {
    return null;
  }
  const segments: string[] = [];
  for (const segment of rest.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') return null;
    segments.push(segment);
  }
  if (prefix === '/') return `/${segments.join('/')}`;
  if (prefix) return `${prefix}${segments.join('/')}`;
  return segments.join('/');
}

function appendSegment(base: string, segment: string): string {
  if (base === '/') return `/${segment}`;
  if (base.endsWith('/')) return `${base}${segment}`;
  return `${base}/${segment}`;
}

/** True when `target` is `root` itself or nested beneath it. */
export function isRestorePathInside(root: string, target: string): boolean {
  const base = normalizeRestorePath(root);
  const path = normalizeRestorePath(target);
  if (base === null || path === null) return false;
  if (path === base) return true;
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return path.startsWith(prefix);
}

/** True only for a path strictly beneath `root` (never the root directory itself). */
export function isRestorePathStrictlyInside(root: string, target: string): boolean {
  const base = normalizeRestorePath(root);
  const path = normalizeRestorePath(target);
  return base !== null && path !== null && path !== base && isRestorePathInside(base, path);
}

/**
 * Resolve a relative or absolute path against the workspace root, or null when
 * it is malformed, escapes, or names the root directory itself.
 */
export function resolveRestorePath(root: string, raw: string): string | null {
  const base = normalizeRestorePath(root);
  const candidate = normalizeRestorePath(raw);
  if (!base || !candidate) return null;
  const absolute = candidate.startsWith('/') || /^[A-Za-z]:\//.test(candidate);
  const target = absolute
    ? candidate
    : normalizeRestorePath(base.endsWith('/') ? `${base}${candidate}` : `${base}/${candidate}`);
  if (!target || target === base || !isRestorePathInside(base, target)) return null;
  return target;
}

/** Path relative to the root (POSIX spelling); the absolute spelling when outside. */
export function restoreRelativePath(root: string, target: string): string {
  const base = normalizeRestorePath(root);
  const path = normalizeRestorePath(target);
  if (!base || !path) return target;
  if (!isRestorePathInside(base, path)) return path;
  if (path === base) return '';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return path.slice(prefix.length);
}

/** Parent directories from just below the root down to the target's parent. */
export function restoreAncestors(root: string, target: string): string[] {
  const base = normalizeRestorePath(root);
  const path = normalizeRestorePath(target);
  if (!base || !path || !isRestorePathStrictlyInside(base, path)) return [];
  const segments = restoreRelativePath(base, path).split('/').filter(Boolean);
  const ancestors: string[] = [];
  let current = base.endsWith('/') && base.length > 1 ? base.slice(0, -1) : base;
  for (const segment of segments.slice(0, -1)) {
    current = appendSegment(current, segment);
    ancestors.push(current);
  }
  return ancestors;
}

/** Keep the final segment of a path (works for normalized absolute paths). */
export function restoreBasename(target: string): string {
  const normalized = normalizeRestorePath(target) ?? target;
  const index = normalized.lastIndexOf('/');
  return index >= 0 ? normalized.slice(index + 1) : normalized;
}

/** Sibling backup path for drifted current content: `<file>.restore-backup-<suffix>`. */
export function restoreBackupPath(target: string, suffix: string | undefined): string {
  const clean = (suffix ?? '')
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const normalized = normalizeRestorePath(target) ?? target;
  return `${normalized}.restore-backup-${clean || 'saved'}`;
}
