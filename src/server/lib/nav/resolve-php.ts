/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * PHP import resolution, through Composer's PSR-4 map.
 *
 * `use App\Models\User;` is a namespace prefix plus a class path, and the
 * prefix-to-directory mapping is `composer.json`'s `autoload.psr-4`. A trait's
 * `use SomeTrait;` carries no namespace at all, so the file's own `namespace`
 * line fills it in — that is the same rule PHP's autoloader applies.
 */

import { dirname, join, resolve } from 'node:path';
import type { NavImport } from '@/shared/lib/code/nav/imports';
import type { ResolveContext, ResolvedImport } from '@/server/lib/nav/resolve';
import { absolutePath, nearestFile, readText } from '@/server/lib/nav/files';

interface ComposerManifest {
  autoload?: { 'psr-4'?: Record<string, string | string[]> };
}

/** The `namespace` a PHP file declares, without the trailing separator. */
export function phpNamespaceOf(text: string): string | null {
  return /^[ \t]*namespace\s+([\w\\]+)\s*;/m.exec(text)?.[1] ?? null;
}

async function readPsr4(context: ResolveContext): Promise<{ base: string; map: Record<string, string[]> } | null> {
  const from = absolutePath(context.scopeDir, context.fromPath);
  const manifest = await nearestFile(dirname(from), context.rootDir, ['composer.json']);
  if (!manifest) return null;
  const text = await readText(manifest);
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as ComposerManifest;
    const raw = parsed.autoload?.['psr-4'];
    if (!raw) return null;
    const map: Record<string, string[]> = {};
    for (const [prefix, value] of Object.entries(raw)) {
      map[prefix.endsWith('\\') ? prefix : `${prefix}\\`] = (Array.isArray(value) ? value : [value]).map((dir) =>
        resolve(dirname(manifest), dir),
      );
    }
    return { base: dirname(manifest), map };
  } catch {
    return null;
  }
}

function classFile(prefixes: Record<string, string[]>, specifier: string): string[] {
  const candidates: string[] = [];
  // The longest prefix wins: `App\` and `App\Models\` are both legal.
  for (const prefix of Object.keys(prefixes).sort((a, b) => b.length - a.length)) {
    if (!specifier.startsWith(prefix)) continue;
    const remainder = specifier.slice(prefix.length).replace(/\\/g, '/');
    if (!remainder) break;
    for (const dir of prefixes[prefix]) candidates.push(join(dir, `${remainder}.php`));
    break;
  }
  return candidates;
}

export async function resolvePhp(imported: NavImport, context: ResolveContext): Promise<ResolvedImport | null> {
  const psr4 = await readPsr4(context);
  if (psr4) {
    const direct = classFile(psr4.map, imported.specifier);
    for (const candidate of direct) {
      if (await Bun.file(candidate).exists()) return { files: [candidate], moduleFile: candidate };
    }
  }

  // `use SomeTrait;` inside a class names a same-namespace type.
  if (!imported.specifier.includes('\\')) {
    const from = absolutePath(context.scopeDir, context.fromPath);
    const namespace = phpNamespaceOf((await readText(from)) ?? '');
    if (namespace) {
      if (psr4) {
        for (const candidate of classFile(psr4.map, `${namespace}\\${imported.specifier}`)) {
          if (await Bun.file(candidate).exists()) return { files: [candidate], moduleFile: candidate };
        }
      }
      const sibling = join(dirname(from), `${imported.specifier.replace(/\\/g, '/')}.php`);
      if (await Bun.file(sibling).exists()) return { files: [sibling], moduleFile: sibling };
    }
  }

  return null;
}
