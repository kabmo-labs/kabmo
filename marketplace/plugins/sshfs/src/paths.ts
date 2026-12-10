/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Remote path rules, shared by the server halves and the browser.
 *
 * Every path the plugin exposes is RELATIVE to the mount root. That is the one
 * invariant traversal safety rests on: the absolute path is computed here from
 * a root the user configured and a relative path that has already been checked
 * for `..`, so no caller can hand a raw `/etc/passwd` to `open`.
 */

/** Collapse `//` and `.`, strip the leading `/`; refuse `..` and backslashes. */
export function normalizeRelative(input: string): string {
  if (/[\u0000\n\\]/.test(input)) throw new Error('path cannot contain NUL, newline or backslash');
  const segments = input.split('/').filter((segment) => segment !== '' && segment !== '.');
  if (segments.includes('..')) throw new Error('path cannot traverse outside the mount root');
  return segments.join('/');
}

/** The same rule as a value, for a caller that reports instead of throwing. */
export function safeRelative(input: string): { ok: true; value: string } | { ok: false; error: string } {
  try {
    return { ok: true, value: normalizeRelative(input) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** The absolute remote path for a root-relative one. */
export function joinRemote(root: string, relative: string): string {
  const base = root === '' ? '/' : root;
  const rel = normalizeRelative(relative);
  if (rel === '') return base === '/' ? '/' : base.replace(/\/+$/, '');
  const prefix = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${prefix}/${rel}`;
}

/** The parent of a root-relative path; the root's parent is the root. */
export function parentOf(relative: string): string {
  const rel = normalizeRelative(relative);
  const cut = rel.lastIndexOf('/');
  return cut <= 0 ? '' : rel.slice(0, cut);
}

/** The last segment of a root-relative path; the root itself is `''`. */
export function nameOf(relative: string): string {
  const rel = normalizeRelative(relative);
  const cut = rel.lastIndexOf('/');
  return cut === -1 ? rel : rel.slice(cut + 1);
}

export function isRoot(relative: string): boolean {
  return normalizeRelative(relative) === '';
}

/**
 * Whether a buffer is binary by the same test `git` uses: a NUL byte in the
 * first 8000 bytes. Invalid UTF-8 alone is not enough — a latin-1 text file is
 * still text a user may want to edit.
 */
export function isBinaryBytes(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 8000);
  for (let index = 0; index < limit; index += 1) {
    if (bytes[index] === 0) return true;
  }
  return false;
}

/** A path's display form: the root shows as `/`. */
export function displayPath(relative: string): string {
  const rel = normalizeRelative(relative);
  return rel === '' ? '/' : `/${rel}`;
}

/** A remote child path given a directory and an entry name. */
export function childOf(directory: string, name: string): string {
  const dir = normalizeRelative(directory);
  return dir === '' ? normalizeRelative(name) : `${dir}/${normalizeRelative(name)}`;
}
