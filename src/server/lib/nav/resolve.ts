/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The module-system dispatch for symbol navigation.
 *
 * Every language answers the same question — "which files could declare the
 * name this import introduced?" — and the answer is a LIST because the same
 * specifier can name a package and a submodule (`from app import models`) or a
 * whole Go directory. A missing answer is honest: the caller then searches the
 * current file and says so.
 *
 * These are syntax-level resolvers, not compilers. They read the project's own
 * manifest (`go.mod`, `composer.json`, `Cargo.toml`) or the runtime resolver
 * (`Bun.resolveSync` for TS), which is what makes a click on an import land on
 * the module a human would pick.
 */

import type { NavImport } from '@/shared/lib/code/nav/imports';
import { resolveTypeScript } from '@/server/lib/nav/resolve-typescript';
import { resolvePython } from '@/server/lib/nav/resolve-python';
import { resolveGo } from '@/server/lib/nav/resolve-go';
import { resolveJava } from '@/server/lib/nav/resolve-java';
import { resolvePhp } from '@/server/lib/nav/resolve-php';
import { resolveRust } from '@/server/lib/nav/resolve-rust';

export interface ResolveContext {
  /** Absolute workspace (or repo) directory the editor panel is scoped to. */
  scopeDir: string;
  /** Absolute workspace root, the ceiling for project-file discovery. */
  rootDir: string;
  /** Workspace-relative path of the file the click happened in. */
  fromPath: string;
}

export interface ResolvedImport {
  /** Absolute candidate files, in the order they should be preferred. */
  files: string[];
  /** The file "open module" should show, or null when the specifier is a directory. */
  moduleFile: string | null;
}

export type Resolver = (imported: NavImport, context: ResolveContext) => Promise<ResolvedImport | null>;

const RESOLVERS: Record<string, Resolver> = {
  typescript: resolveTypeScript,
  tsx: resolveTypeScript,
  javascript: resolveTypeScript,
  jsx: resolveTypeScript,
  python: resolvePython,
  go: resolveGo,
  java: resolveJava,
  php: resolvePhp,
  rust: resolveRust,
};

export function importResolver(language: string): Resolver | null {
  return RESOLVERS[language] ?? null;
}
