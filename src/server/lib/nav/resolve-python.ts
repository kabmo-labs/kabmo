/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Python import resolution, by package layout.
 *
 * A dotted specifier is a path below one of the import roots (`src/` for the
 * src layout, the project root otherwise), and a dotted FROM may name a module
 * OR a submodule: `from app import models` means both `app/__init__.py` and
 * `app/models.py` are candidates, and only the latter declares `models`. Both
 * are returned, so the menu can rank them by what they actually contain.
 *
 * Relative imports are resolved against the current file's package, which is
 * the one rule that keeps `from . import sibling` working without reading
 * `sys.path`.
 */

import { dirname, join, resolve } from 'node:path';
import type { NavImport } from '@/shared/lib/code/nav/imports';
import type { ResolveContext, ResolvedImport } from '@/server/lib/nav/resolve';
import { absolutePath } from '@/server/lib/nav/files';

function importRoots(context: ResolveContext): string[] {
  return [
    ...new Set([
      resolve(context.scopeDir),
      resolve(context.scopeDir, 'src'),
      resolve(context.rootDir),
      resolve(context.rootDir, 'src'),
    ]),
  ];
}

async function existingModule(base: string): Promise<string | null> {
  for (const candidate of [`${base}.py`, join(base, '__init__.py')]) {
    if (await Bun.file(candidate).exists()) return candidate;
  }
  return null;
}

/** The directory a relative specifier's dots walk up from. */
function relativeBase(fromAbsolute: string, level: number): string {
  let base = dirname(fromAbsolute);
  for (let step = 1; step < level; step += 1) base = dirname(base);
  return base;
}

export async function resolvePython(imported: NavImport, context: ResolveContext): Promise<ResolvedImport | null> {
  const from = absolutePath(context.scopeDir, context.fromPath);
  const dots = /^\.+/.exec(imported.specifier)?.[0] ?? '';
  const remainder = imported.specifier.slice(dots.length);
  const segments = remainder.split('.').filter(Boolean);

  let bases: string[];
  if (dots) {
    bases = [relativeBase(from, dots.length)];
  } else {
    bases = importRoots(context);
  }

  const files: string[] = [];
  let moduleFile: string | null = null;
  for (const base of bases) {
    const moduleBase = segments.length > 0 ? join(base, ...segments) : base;
    const module = await existingModule(moduleBase);
    // `from . import sibling` — the local name IS the submodule.
    const submodule = imported.local !== '*' ? await existingModule(join(moduleBase, imported.local)) : null;
    if (module) {
      files.push(module);
      moduleFile ??= module;
    }
    if (submodule) files.push(submodule);
    if (!module && submodule) moduleFile ??= submodule;
  }

  // `from . import sibling` leaves `segments` empty, so the parent package's
  // `__init__.py` is a false first answer: prefer the submodule that was asked
  // for by name.
  if (dots && segments.length === 0 && imported.local !== '*' && files.length > 1) {
    const submodules = files.filter((file) => !file.endsWith('__init__.py'));
    if (submodules.length > 0) moduleFile = submodules[0];
  }

  const unique = [...new Set(files)];
  return unique.length > 0 ? { files: unique, moduleFile } : null;
}
