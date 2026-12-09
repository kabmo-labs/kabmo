/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Java import resolution, by source root.
 *
 * `import com.example.models.User` is a path below a source root, and the roots
 * are the Maven/Gradle convention this editor's users keep: `src/main/java` and
 * `src/test/java` (plus the project root, for a flat layout). A wildcard import
 * names a package, so its answer is every file whose own `package` line matches
 * — the only way to know what `a.b.*` actually contains without a type index.
 */

import { join, resolve } from 'node:path';
import type { NavImport } from '@/shared/lib/code/nav/imports';
import type { ResolveContext, ResolvedImport } from '@/server/lib/nav/resolve';
import { absolutePath, filesWithExtension, readText } from '@/server/lib/nav/files';

function sourceRoots(context: ResolveContext): string[] {
  return [
    ...new Set([
      resolve(context.scopeDir, 'src/main/java'),
      resolve(context.scopeDir, 'src/test/java'),
      resolve(context.scopeDir, 'src'),
      resolve(context.scopeDir),
    ]),
  ];
}

function classPath(specifier: string): string {
  return specifier.split('.').join('/') + '.java';
}

/** The `package` line a file declares, or null. */
export function javaPackageOf(text: string): string | null {
  return /^[ \t]*package\s+([\w.]+)\s*;/m.exec(text)?.[1] ?? null;
}

export async function resolveJava(imported: NavImport, context: ResolveContext): Promise<ResolvedImport | null> {
  if (imported.wildcard) {
    const files: string[] = [];
    for (const root of sourceRoots(context)) {
      const directory = join(root, imported.specifier.split('.').join('/'));
      for (const file of await filesWithExtension(directory, '.java')) {
        const text = await readText(file);
        if (text && javaPackageOf(text) === imported.specifier) files.push(file);
      }
    }
    return files.length > 0 ? { files, moduleFile: null } : null;
  }

  for (const root of sourceRoots(context)) {
    const candidate = join(root, classPath(imported.specifier));
    if (await Bun.file(candidate).exists()) return { files: [candidate], moduleFile: candidate };
  }
  return null;
}

/** A class in the file's own package, which Java does not import. */
export async function samePackageJavaFile(context: ResolveContext, name: string): Promise<string | null> {
  const from = absolutePath(context.scopeDir, context.fromPath);
  const text = await readText(from);
  const packageName = text ? javaPackageOf(text) : null;
  if (!packageName) return null;
  for (const root of sourceRoots(context)) {
    const candidate = join(root, classPath(`${packageName}.${name}`));
    if (await Bun.file(candidate).exists()) return candidate;
  }
  return null;
}

/**
 * A type imported by a wildcard (`import a.model.*;`), by Java's own file
 * convention: a public top-level type lives in `<Name>.java` beside its
 * package. This is the cheap answer; `resolveJava`'s package scan is the
 * fallback for a type that shares a file with another one.
 */
export async function javaWildcardType(context: ResolveContext, specifier: string, name: string): Promise<string | null> {
  for (const root of sourceRoots(context)) {
    const candidate = join(root, specifier.split('.').join('/'), `${name}.java`);
    if (await Bun.file(candidate).exists()) return candidate;
  }
  return null;
}
