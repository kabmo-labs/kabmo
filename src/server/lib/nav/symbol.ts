/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Where does the identifier under this click come from?" — one answer for one
 * click, assembled from the file, its imports and the module systems those
 * imports belong to.
 *
 * The search order is deliberate: the current file first (a local shadows an
 * import), then the imported module(s), then the language's same-package rule
 * where it has one (Java and Go do not import a sibling in the same package;
 * PHP names a trait without its namespace). Every candidate is a DECLARATION
 * read by the outline scanner, never a bare text match, so a comment mentioning
 * the name cannot become a destination.
 *
 * Precision is syntactic, and honest about it: a member access on a value
 * (`user.name`) carries no type, so the resolver offers the members the target
 * module declares and leaves the rest to the current file.
 */

import { getLanguageFromPath } from '@/shared/lib/code/language';
import { lineStartOffset } from '@/shared/lib/code/editor/lines';
import { outlineForPath } from '@/shared/lib/code/outline/extract';
import { identifierAt, isMaskedOffset, languageSupportsImplementations } from '@/shared/lib/code/nav/identifier';
import { parseImports } from '@/shared/lib/code/nav/imports';
import type { NavLocation, NavModule, NavSymbolResult } from '@/shared/lib/code/nav/types';
import {
  absolutePath,
  currentFileDeclarations,
  dedupeLocations,
  isInside,
  readText,
  relativePath,
  scanDeclarations,
} from '@/server/lib/nav/files';
import { importResolver } from '@/server/lib/nav/resolve';
import { javaWildcardType, samePackageJavaFile } from '@/server/lib/nav/resolve-java';
import { samePackageGoFiles } from '@/server/lib/nav/resolve-go';
import { resolvePhp } from '@/server/lib/nav/resolve-php';
import { jsxAttributeElement, jsxPropFallback, memberFallback } from '@/server/lib/nav/members';
import { reexportsFor } from '@/server/lib/nav/reexports';

const MAX_DEFINITIONS = 30;

/**
 * The top-level type a member belongs to, read from the SAME outline the menu
 * draws. A member's line is below its type's line, and the nearest type above it
 * is its container in every language here — a nested class inside a class is the
 * one case this could miss, and the server then simply answers no enclosing
 * type rather than a wrong one.
 */
async function enclosingTypeOf(scopeDir: string, location: NavLocation): Promise<string | null> {
  if (location.kind !== 'method' && location.kind !== 'variable') return null;
  const text = await readText(absolutePath(scopeDir, location.path));
  if (!text) return null;
  let enclosing: string | null = null;
  for (const symbol of outlineForPath(location.path, text)) {
    if (symbol.line >= location.line) break;
    if (symbol.depth !== 0) continue;
    if (!['class', 'interface', 'trait', 'struct', 'impl', 'enum'].includes(symbol.kind)) continue;
    enclosing = symbol.name;
  }
  return enclosing;
}

export interface SymbolQuery {
  scopeDir: string;
  rootDir: string;
  path: string;
  /** 1-based. */
  line: number;
  /** 1-based. */
  column: number;
}

async function scanTarget(
  scopeDir: string,
  absolute: string,
  name: string,
): Promise<NavLocation[]> {
  if (!isInside(scopeDir, absolute)) return [];
  const text = await readText(absolute);
  if (!text) return [];
  return scanDeclarations(relativePath(scopeDir, absolute), text, name);
}

/**
 * Declarations reachable through `files` and their re-export barrels.
 *
 * A workspace package (`@kabmo-labs/kabmo-ui`) and a `hooks/` folder present an
 * API through `index.ts`, so the import's resolved file frequently only names
 * the symbol. Two hops cover the nesting these packages actually use; a miss
 * stays a miss rather than turning into a workspace-wide guess.
 */
async function scanImported(
  context: { scopeDir: string; rootDir: string; fromPath: string },
  files: string[],
  name: string,
): Promise<NavLocation[]> {
  const seen = new Set(files);
  let frontier = files;
  for (let hop = 0; hop <= 2 && frontier.length > 0; hop += 1) {
    const out: NavLocation[] = [];
    const next: string[] = [];
    for (const file of frontier) {
      out.push(...(await scanTarget(context.scopeDir, file, name)));
      const text = await readText(file);
      if (!text) continue;
      // A barrel's own relative specifier resolves from the BARREL.
      const hopContext = { ...context, fromPath: relativePath(context.scopeDir, file) };
      const resolver = importResolver(getLanguageFromPath(hopContext.fromPath));
      if (!resolver) continue;
      for (const edge of reexportsFor(text, name)) {
        const nested = await resolver({ local: edge.name, specifier: edge.specifier }, hopContext);
        for (const target of nested?.files ?? []) {
          if (seen.has(target)) continue;
          seen.add(target);
          next.push(target);
        }
      }
    }
    if (out.length > 0) return out;
    frontier = next;
  }
  return [];
}

export async function resolveSymbol(query: SymbolQuery): Promise<NavSymbolResult | null> {
  const { scopeDir, rootDir, path } = query;
  const absolute = absolutePath(scopeDir, path);
  const text = await readText(absolute);
  if (!text) return null;

  const language = getLanguageFromPath(path);
  const lineIndex = Math.max(0, query.line - 1);
  const offset = Math.min(
    Math.max(0, text.length - 1),
    lineStartOffset(text, lineIndex) + Math.max(0, query.column - 1),
  );
  if (isMaskedOffset(text, offset, language)) return null;
  const hit = identifierAt(text, offset);
  if (!hit) return null;

  const name = hit.name;
  const definitions: NavLocation[] = currentFileDeclarations(path, text, language, name);
  let module: NavModule | null = null;
  const context = { scopeDir, rootDir, fromPath: path };
  const imports = parseImports(language, text);
  const qualifier = hit.chain.length > 1 ? hit.chain[0] : name;
  const imported =
    imports.find((entry) => entry.local === qualifier) ??
    imports.find((entry) => entry.local === name);

  if (imported) {
    const resolver = importResolver(language);
    const resolved = resolver ? await resolver(imported, context) : null;
    if (resolved) {
      module = {
        specifier: imported.specifier,
        path: resolved.moduleFile ? relativePath(scopeDir, resolved.moduleFile) : null,
      };
      definitions.push(...(await scanImported(context, resolved.files, name)));
    }
  }

  // A member of a value (`editor.onChange`): the outline cannot see an
  // interface field, so the receiver's type or factory supplies the answer.
  if (hit.index > 0 && definitions.length === 0) {
    definitions.push(...(await memberFallback(context, text, hit.chain[0], name, hit.start)));
  }

  // A type used without a qualifier because its package was imported with a
  // wildcard (`import a.model.*; Thing`). Java names the file after the type,
  // which answers this without scanning the package first.
  if (definitions.length === 0 && hit.chain.length === 1) {
    for (const wildcard of imports.filter((entry) => entry.wildcard)) {
      if (language === 'java') {
        const file = await javaWildcardType(context, wildcard.specifier, name);
        if (file) definitions.push(...(await scanTarget(scopeDir, file, name)));
      }
      if (definitions.length > 0) break;
      const resolver = importResolver(language);
      const resolved = resolver ? await resolver(wildcard, context) : null;
      if (resolved) definitions.push(...(await scanImported(context, resolved.files, name)));
      if (definitions.length > 0) break;
    }
  }

  // A JSX prop name (`<Panel onScroll={…}>`): the declaration is the field in
  // the component's props interface.
  if (definitions.length === 0 && hit.chain.length === 1) {
    const element = jsxAttributeElement(text, hit.start, hit.end);
    if (element) definitions.push(...(await jsxPropFallback(context, text, element, name)));
  }

  // The language's same-package rule, when nothing was imported.
  if (!imported && hit.chain.length === 1) {
    if (language === 'java') {
      const sibling = await samePackageJavaFile(context, name);
      if (sibling) definitions.push(...(await scanTarget(scopeDir, sibling, name)));
    } else if (language === 'go') {
      for (const file of await samePackageGoFiles(context)) {
        definitions.push(...(await scanTarget(scopeDir, file, name)));
      }
    } else if (language === 'php') {
      const sibling = await resolvePhp({ local: name, specifier: name }, context);
      for (const file of sibling?.files ?? []) definitions.push(...(await scanTarget(scopeDir, file, name)));
    }
  }

  const unique = dedupeLocations(definitions).sort((a, b) => {
    // Same-file first, then source order.
    if (a.path === path && b.path !== path) return -1;
    if (b.path === path && a.path !== path) return 1;
    if (a.path !== b.path) return a.path.localeCompare(b.path);
    return a.line - b.line;
  });

  return {
    identifier: name,
    chain: hit.chain,
    language,
    definitions: unique.slice(0, MAX_DEFINITIONS),
    module,
    implementations: languageSupportsImplementations(language),
    kind: unique[0]?.kind ?? null,
    enclosing: unique[0] ? await enclosingTypeOf(scopeDir, unique[0]) : null,
  };
}
