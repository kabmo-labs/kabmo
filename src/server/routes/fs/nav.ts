/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `GET /api/fs/nav` — the declaration(s) of the identifier at a line/column.
 * `GET /api/fs/nav/implementations` — the declarations that implement a name.
 *
 * The editor asks the first on every ⌘/Ctrl-click and the second only when the
 * menu's implementation row is chosen, because listing implementations is a
 * workspace-wide ripgrep while resolving one click is a few file reads.
 *
 * Inputs are the same scope pair every editor route uses (`root` + relative
 * `repo`) plus a path relative to that scope. The path is resolved and
 * contained before it is read; a traversal attempt is a 400, not a read
 * outside the workspace.
 */

import { json, type LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { getDefaultFsRoot, resolveRoot } from '@kabmo-labs/kabmo-workspace/root/root';
import { isMockMode } from '@kabmo-labs/kabmo-runtime-flags';
import { scopeToRepo } from '@/server/lib/fs/repo-scope';
import { absolutePath, isInside } from '@/server/lib/nav/files';
import { resolveSymbol } from '@/server/lib/nav/symbol';
import { resolveImplementations } from '@/server/lib/nav/implementations';
import { resolveReferences } from '@/server/lib/nav/references';

async function scopeFrom(url: URL): Promise<{ rootDir: string; scopeDir: string } | Response> {
  const rootDir = await resolveRoot(url.searchParams.get('root'), await getDefaultFsRoot(isMockMode()));
  let scopeDir: string;
  try {
    scopeDir = await scopeToRepo(rootDir, url.searchParams.get('repo'));
  } catch {
    return json({ error: 'Invalid repo path' }, { status: 400 });
  }
  return { rootDir, scopeDir };
}

function positiveInteger(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function navLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const scope = await scopeFrom(url);
  if (scope instanceof Response) return scope;

  const path = (url.searchParams.get('path') ?? '').replace(/^\/+/, '');
  const line = positiveInteger(url.searchParams.get('line'));
  const column = positiveInteger(url.searchParams.get('column'));
  if (!path) return json({ error: 'A path is required' }, { status: 400 });
  if (line === null || column === null) return json({ error: 'line and column are required (1-based)' }, { status: 400 });

  const absolute = absolutePath(scope.scopeDir, path);
  if (!isInside(scope.scopeDir, absolute)) return json({ error: 'Path is outside the workspace' }, { status: 400 });

  const result = await resolveSymbol({
    scopeDir: scope.scopeDir,
    rootDir: scope.rootDir,
    path,
    line,
    column,
  });
  return json(result);
}

export async function implementationsLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const scope = await scopeFrom(url);
  if (scope instanceof Response) return scope;

  const name = (url.searchParams.get('name') ?? '').trim();
  const language = (url.searchParams.get('language') ?? '').trim();
  const member = (url.searchParams.get('member') ?? '').trim() || null;
  if (!name || !language) return json({ error: 'name and language are required' }, { status: 400 });

  return json(await resolveImplementations(scope.scopeDir, language, name, member));
}

export async function referencesLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const scope = await scopeFrom(url);
  if (scope instanceof Response) return scope;

  const name = (url.searchParams.get('name') ?? '').trim();
  const language = (url.searchParams.get('language') ?? '').trim();
  if (!name || !language) return json({ error: 'name and language are required' }, { status: 400 });

  return json({ locations: await resolveReferences(scope.scopeDir, language, name) });
}
