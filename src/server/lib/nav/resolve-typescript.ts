/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * TS/JS module resolution, through Bun's own resolver.
 *
 * `Bun.resolveSync` already understands relative files, the workspace's
 * `tsconfig` paths (`@/…`) and workspace packages (`@kabmo-labs/…`), which is
 * the entire map this repository uses. Measured on the editor's own imports:
 * 0.1–0.8 ms per specifier. A specifier that lands inside `node_modules` is
 * answered null — the editor has no business opening a published `.mjs` as the
 * source of a name.
 */

import { dirname, extname, resolve } from 'node:path';
import type { NavImport } from '@/shared/lib/code/nav/imports';
import type { ResolveContext, ResolvedImport } from '@/server/lib/nav/resolve';
import { absolutePath } from '@/server/lib/nav/files';

/** Extensions Bun may answer with that still are the module's own source. */
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte']);

export async function resolveTypeScript(imported: NavImport, context: ResolveContext): Promise<ResolvedImport | null> {
  const from = absolutePath(context.scopeDir, context.fromPath);
  let resolved: string;
  try {
    resolved = Bun.resolveSync(imported.specifier, dirname(from));
  } catch {
    return null;
  }
  if (resolved.replace(/\\/g, '/').includes('/node_modules/')) return null;
  if (!SOURCE_EXTENSIONS.has(extname(resolved))) return null;
  const absolute = resolve(resolved);
  return { files: [absolute], moduleFile: absolute };
}
