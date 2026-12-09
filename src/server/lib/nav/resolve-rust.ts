/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Rust import resolution, inside one crate.
 *
 * `use crate::models::User;` names a module path plus the item; a module is
 * either `models.rs` or `models/mod.rs`, and the item is the last segment. Both
 * layouts are tried, because a 2015 crate and a 2018 crate disagree about where
 * the file lives while the `use` line looks the same.
 *
 * Paths that leave the crate (`use serde::Deserialize`) are answered null: their
 * source is in the registry, not in this workspace.
 */

import { basename, dirname, join } from 'node:path';
import type { NavImport } from '@/shared/lib/code/nav/imports';
import type { ResolveContext, ResolvedImport } from '@/server/lib/nav/resolve';
import { absolutePath, nearestFile } from '@/server/lib/nav/files';

/** The directory holding a file module's own submodules. */
function selfDirectory(fromAbsolute: string): string {
  const stem = basename(fromAbsolute).replace(/\.rs$/, '');
  if (stem === 'lib' || stem === 'main' || stem === 'mod') return dirname(fromAbsolute);
  const directory = join(dirname(fromAbsolute), stem);
  // `src/a.rs` and `src/a/mod.rs` both exist in the wild; prefer the flat file's
  // sibling directory when the source file is not itself a `mod.rs`.
  return directory;
}

async function rustModuleFile(base: string): Promise<string | null> {
  for (const candidate of [`${base}.rs`, join(base, 'mod.rs')]) {
    if (await Bun.file(candidate).exists()) return candidate;
  }
  return null;
}

export async function resolveRust(imported: NavImport, context: ResolveContext): Promise<ResolvedImport | null> {
  const from = absolutePath(context.scopeDir, context.fromPath);
  const cargo = await nearestFile(dirname(from), context.rootDir, ['Cargo.toml']);
  if (!cargo) return null;
  // The manifest's location is the fact: Cargo requires the crate root at
  // `src/` beside it.
  const crateRoot = join(dirname(cargo), 'src');

  const parts = imported.specifier.replace(/^::/, '').split('::').filter(Boolean);
  if (parts.length === 0) return null;

  let base: string;
  const head = parts.shift() as string;
  if (head === 'crate') {
    base = crateRoot;
  } else if (head === 'self') {
    base = selfDirectory(from);
  } else if (head === 'super') {
    base = dirname(selfDirectory(from));
    while (parts[0] === 'super') {
      parts.shift();
      base = dirname(base);
    }
  } else {
    // Rust 2018 allows `use models::User` for a crate-root module.
    base = crateRoot;
    parts.unshift(head);
  }

  if (parts.length === 0) return null;
  const files: string[] = [];
  let moduleFile: string | null = null;

  if (parts.length > 1) {
    const module = await rustModuleFile(join(base, ...parts.slice(0, -1)));
    if (module) {
      files.push(module);
      moduleFile = module;
    }
  }
  const whole = await rustModuleFile(join(base, ...parts));
  if (whole) {
    files.push(whole);
    moduleFile ??= whole;
  }

  const unique = [...new Set(files)];
  return unique.length > 0 ? { files: unique, moduleFile } : null;
}
