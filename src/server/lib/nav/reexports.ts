/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The re-export edges of a module: `export { X } from './x'`, `export { X as Y }`,
 * `export * from './x'`.
 *
 * A barrel is the normal way a workspace package and a `hooks/` folder present
 * an API, so the file an import names is often not the file that declares the
 * symbol. Following one or two of these edges is what turns `PanelHostProvider`
 * from "not found" into the module that actually implements it.
 *
 * Kept syntactic: an `export *` cannot be filtered without evaluating the
 * module, so it is followed for any name, and the declaration scan is what
 * discards the misses.
 */

export interface Reexport {
  /** The specifier as written in the barrel. */
  specifier: string;
  /** The name the target module declares (the alias rule resolved). */
  name: string;
}

/**
 * Re-exports of `local` from `text`, in source order.
 *
 * `includeStar` is false for a MEMBER lookup: `export *` names no symbol, and
 * following it to find a field called `value` found an unrelated interface in
 * another module. A top-level symbol may legitimately live behind a star, so
 * the definition path leaves it on.
 */
export function reexportsFor(text: string, local: string, includeStar = true): Reexport[] {
  const out: Reexport[] = [];
  for (const match of text.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}\s+from\s+['"]([^'"]+)['"]/g)) {
    for (const entry of match[1].split(',')) {
      const [original, alias] = entry.trim().split(/\s+as\s+/);
      if (!original) continue;
      if ((alias ?? original).trim() !== local) continue;
      out.push({ specifier: match[2], name: original.trim() });
    }
  }
  if (includeStar) {
    for (const match of text.matchAll(/export\s+\*\s+from\s+['"]([^'"]+)['"]/g)) {
      out.push({ specifier: match[1], name: local });
    }
  }
  return out;
}
