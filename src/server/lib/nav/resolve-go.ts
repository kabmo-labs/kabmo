/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Go import resolution, by module path.
 *
 * A Go package IS a directory: `import "example.com/app/models"` names every
 * `.go` file in it, and a declaration may live in any one of them. The module
 * prefix comes from the nearest `go.mod`, so a monorepo with one module per
 * service resolves each import against its own service root.
 *
 * External modules are answered null: their source is in the module cache, not
 * in this workspace, and opening it would be a different product.
 */

import { dirname, join } from 'node:path';
import type { NavImport } from '@/shared/lib/code/nav/imports';
import type { ResolveContext, ResolvedImport } from '@/server/lib/nav/resolve';
import { absolutePath, filesWithExtension, nearestFile, readText } from '@/server/lib/nav/files';

export async function resolveGo(imported: NavImport, context: ResolveContext): Promise<ResolvedImport | null> {
  const from = absolutePath(context.scopeDir, context.fromPath);
  const goMod = await nearestFile(dirname(from), context.rootDir, ['go.mod']);
  if (!goMod) return null;
  const manifest = await readText(goMod);
  const modulePath = manifest ? /^module\s+(\S+)/m.exec(manifest)?.[1] : undefined;
  if (!modulePath) return null;
  if (imported.specifier !== modulePath && !imported.specifier.startsWith(`${modulePath}/`)) return null;

  const packageDir =
    imported.specifier === modulePath
      ? dirname(goMod)
      : join(dirname(goMod), imported.specifier.slice(modulePath.length + 1));
  const files = (await filesWithExtension(packageDir, '.go')).filter((file) => !file.endsWith('_test.go'));
  if (files.length === 0) return null;
  // The package is a directory, so "open module" opens its first file — a file
  // is what the editor can show, and a directory would be a dead row.
  return { files, moduleFile: files[0] };
}

/** The package directory of the file itself, for a same-package reference. */
export async function samePackageGoFiles(context: ResolveContext): Promise<string[]> {
  const from = absolutePath(context.scopeDir, context.fromPath);
  return (await filesWithExtension(dirname(from), '.go')).filter((file) => !file.endsWith('_test.go'));
}
