/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Filesystem and outline plumbing for symbol navigation.
 *
 * The server answers "where is this name declared" by reading the same outline
 * the panel already draws, so a definition row and an outline row can never
 * disagree about a line or a column. Nothing is cached: a click happens after
 * the user edited the buffer and possibly saved it, and a stale line is a wrong
 * jump. The files involved are small and the scan is ~1 ms each.
 */

import { readdir } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { outlineForPath } from '@/shared/lib/code/outline/extract';
import { localDeclarations } from '@/shared/lib/code/nav/local';
import type { NavLocation } from '@/shared/lib/code/nav/types';

/** A workspace-relative path with forward slashes, the shape the editor speaks. */
export function relativePath(scopeDir: string, absolute: string): string {
  return relative(scopeDir, absolute).split(sep).join('/');
}

export function absolutePath(scopeDir: string, relativePathname: string): string {
  return resolve(scopeDir, relativePathname);
}

/** Whether `absolute` is `scopeDir` itself or lives under it. */
export function isInside(scopeDir: string, absolute: string): boolean {
  const from = resolve(scopeDir);
  const to = resolve(absolute);
  return to === from || to.startsWith(from + sep);
}

/** The file's text, or null when it cannot be read. */
export async function readText(absolute: string): Promise<string | null> {
  try {
    const file = Bun.file(absolute);
    if (!(await file.exists())) return null;
    return await file.text();
  } catch {
    return null;
  }
}

/** The declarations of `name` in an already-read document. */
export function scanDeclarations(relativePathname: string, text: string, name: string): NavLocation[] {
  const symbols = outlineForPath(relativePathname, text).filter((symbol) => symbol.name === name);
  return symbols.map((symbol) => ({
    path: relativePathname,
    line: symbol.line,
    column: symbol.column,
    length: name.length,
    kind: symbol.kind,
  }));
}

/**
 * The current file's declarations: outline first (file level and members), then
 * the line scan for locals the outline does not report.
 */
export function currentFileDeclarations(relativePathname: string, text: string, language: string, name: string): NavLocation[] {
  const outline = scanDeclarations(relativePathname, text, name);
  const locals = localDeclarations(text, language, name).map((entry) => ({
    ...entry,
    path: relativePathname,
  }));
  return dedupeLocations([...outline, ...locals]).sort((a, b) => a.line - b.line);
}

/** One location per file/line/column; two rules can name the same declaration. */
export function dedupeLocations(locations: NavLocation[]): NavLocation[] {
  const seen = new Set<string>();
  const out: NavLocation[] = [];
  for (const location of locations) {
    const key = `${location.path}:${location.line}:${location.column}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(location);
  }
  return out;
}

/** Directory entries with one extension, sorted, no recursion. */
export async function filesWithExtension(directory: string, extension: string): Promise<string[]> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
      .map((entry) => entry.name)
      .sort()
      .map((name) => join(directory, name));
  } catch {
    return [];
  }
}

/**
 * The nearest ancestor holding `filename`, at or above `startDir` and no higher
 * than `ceiling`.
 *
 * Used for the per-language project files (`go.mod`, `composer.json`,
 * `Cargo.toml`, `pyproject.toml`): a monorepo holds one per crate/package, and
 * the nearest one is the module system that governs this file.
 */
export async function nearestFile(startDir: string, ceiling: string, filenames: readonly string[]): Promise<string | null> {
  const stop = resolve(ceiling);
  let current = resolve(startDir);
  for (;;) {
    for (const filename of filenames) {
      const candidate = join(current, filename);
      if (await Bun.file(candidate).exists()) return candidate;
    }
    if (current === stop) return null;
    const parent = dirname(current);
    if (parent === current) return null;
    if (!isInside(stop, parent)) return null;
    current = parent;
  }
}
