/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The receiver-based fallback: `editor.onChange`.
 *
 * The outline knows declarations and class members; a hook's callback lives in
 * an INTERFACE or in the object a factory returns, and neither is an outline
 * row. A click on such a member has two syntactic clues, and this module uses
 * both without pretending to be a type checker:
 *
 * - the receiver's annotated type (`editor: UseFileEditorResult`) — resolved
 *   through its import, following a re-export barrel when the type is not
 *   declared in the module the import names;
 * - the receiver's initializer (`const scroll = useScrollRestore(…)`) — the
 *   called factory's module is where the returned shape is written down.
 *
 * The current file is searched last, for an inline object type
 * (`options: { onOpen: () => void }`). Nothing here guesses across the
 * workspace: a member that neither clue names is left unanswered.
 */

import { getLanguageFromPath } from '@/shared/lib/code/language';
import { parseImports } from '@/shared/lib/code/nav/imports';
import { memberDeclarations } from '@/shared/lib/code/nav/member';
import type { NavLocation } from '@/shared/lib/code/nav/types';
import { dirname, join } from 'node:path';
import { absolutePath, dedupeLocations, isInside, readText, relativePath } from '@/server/lib/nav/files';
import { importResolver, type ResolveContext } from '@/server/lib/nav/resolve';
import { javaWildcardType } from '@/server/lib/nav/resolve-java';
import { reexportsFor } from '@/server/lib/nav/reexports';

const MAX_RESULTS = 20;
const MAX_HOPS = 2;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Type names the receiver has in this file.
 *
 * Two spellings, because two families of language: a TS annotation
 * (`editor: UseFileEditorResult`) and a Java declaration or parameter
 * (`AllSettings s = new AllSettings(…)`, `void run(User user)`). A primitive
 * name is filtered out — it names no member to navigate to.
 */
function typeNamesOf(text: string, receiver: string, before: number): string[] {
  const out: string[] = [];
  const annotation = new RegExp(String.raw`\b${escapeRegExp(receiver)}\s*:\s*([A-Za-z_$][\w$]*)`, 'g');
  for (const match of text.matchAll(annotation)) {
    if (match.index < before) out.push(match[1]);
  }

  const javaDeclaration = new RegExp(
    String.raw`(?:^[ \t]*|[;{(,]\s*)(?:final\s+)?([A-Z][\w$]*)(?:<[^>]*>)?(?:\[\])?\s+${escapeRegExp(receiver)}\s*(?:[=;,)]|$)`,
    'gm',
  );
  for (const match of text.matchAll(javaDeclaration)) {
    if (match.index < before) out.push(match[1]);
  }

  const javaParameter = new RegExp(
    String.raw`\(([^)]*)\b([A-Z][\w$]*)(?:<[^>]*>)?\s+${escapeRegExp(receiver)}\s*[,)]`,
    'g',
  );
  for (const match of text.matchAll(javaParameter)) {
    if (match.index < before) out.push(match[2]);
  }

  return [...new Set(out.filter((name) => !/^(?:string|number|boolean|any|unknown|void|object|symbol|bigint|int|long|double|float|char|byte|short)$/.test(name)))];
}

/**
 * The property a Java accessor names, or null.
 *
 * Lombok generates `getClientId()` from `clientId`, so the accessor has no
 * declaration of its own and the FIELD is the honest destination.
 */
export function javaPropertyOf(member: string): string | null {
  const match = /^(?:get|set|is)([A-Z][\w$]*)$/.exec(member);
  if (!match) return null;
  return match[1][0].toLowerCase() + match[1].slice(1);
}

/** Factories the receiver is initialised from (`const x = useX(…)`). */
function calleesOf(text: string, receiver: string, before: number): string[] {
  const out: string[] = [];
  const pattern = new RegExp(
    String.raw`\b(?:const|let|var)\s+${escapeRegExp(receiver)}\s*=\s*(?:await\s+)?([A-Za-z_$][\w$]*)\s*\(`,
    'g',
  );
  for (const match of text.matchAll(pattern)) {
    if (match.index < before) out.push(match[1]);
  }
  return [...new Set(out)];
}

async function locationsIn(scopeDir: string, absolute: string, member: string): Promise<NavLocation[]> {
  if (!isInside(scopeDir, absolute)) return [];
  const text = await readText(absolute);
  if (!text) return [];
  const path = relativePath(scopeDir, absolute);
  return memberDeclarations(text, getLanguageFromPath(path), member).map((entry) => ({ ...entry, path }));
}

export async function memberInModule(
  context: ResolveContext,
  specifier: string,
  member: string,
  typeName?: string,
  includeStar = false,
): Promise<NavLocation[]> {
  const resolver = importResolver(getLanguageFromPath(context.fromPath));
  if (!resolver) return [];
  const resolved = await resolver({ local: typeName ?? member, specifier }, context);
  if (!resolved) return [];

  const out: NavLocation[] = [];
  for (const file of resolved.files) out.push(...(await locationsIn(context.scopeDir, file, member)));
  if (out.length > 0) return out;

  // The module may only re-export the type. Follow its own barrel statements,
  // one hop per level, and only for the type the receiver names.
  if (!typeName) return [];
  let frontier = resolved.files;
  for (let hop = 0; hop < MAX_HOPS && frontier.length > 0; hop += 1) {
    const next: string[] = [];
    for (const file of frontier) {
      const text = await readText(file);
      if (!text) continue;
      // A barrel's own relative specifier resolves from the BARREL, not from
      // the file the click happened in.
      const hopContext: ResolveContext = { ...context, fromPath: relativePath(context.scopeDir, file) };
      const hopResolver = importResolver(getLanguageFromPath(hopContext.fromPath));
      if (!hopResolver) continue;
      for (const { specifier, name } of reexportsFor(text, typeName, includeStar)) {
        const nested = await hopResolver({ local: name, specifier }, hopContext);
        for (const target of nested?.files ?? []) {
          if (next.includes(target)) continue;
          next.push(target);
          out.push(...(await locationsIn(context.scopeDir, target, member)));
        }
      }
    }
    if (out.length > 0) return out;
    frontier = next;
  }
  return out;
}

/**
 * The member's declaration, through the receiver's type or the factory it came
 * from, then through the current file's own inline types.
 *
 * Ordered and capped: a hook returned as a named interface is the common case,
 * and the current file is a fallback rather than a peer — a local mention in a
 * doc comment must not outrank the type the receiver actually has.
 */
export async function memberFallback(
  context: ResolveContext,
  text: string,
  receiver: string,
  member: string,
  /** Absolute offset of the click; a later declaration of the same name is in another scope. */
  position: number,
): Promise<NavLocation[]> {
  const imports = parseImports(getLanguageFromPath(context.fromPath), text);
  const imported = (name: string) => imports.find((entry) => entry.local === name);

  const out: NavLocation[] = [];
  const isJava = getLanguageFromPath(context.fromPath) === 'java';
  const wildcards = imports.filter((entry) => entry.wildcard);
  for (const typeName of typeNamesOf(text, receiver, position)) {
    const entry = imported(typeName);
    if (entry) {
      const direct = await memberInModule(context, entry.specifier, member, typeName);
      out.push(...direct);
      // A Lombok accessor has no source line; its field does.
      if (direct.length === 0 && isJava) {
        const property = javaPropertyOf(member);
        if (property) out.push(...(await memberInModule(context, entry.specifier, property, typeName)));
      }
      continue;
    }
    if (!isJava) continue;
    const direct: NavLocation[] = [];
    // A wildcard package or the same package: Java names the file after the type.
    for (const wildcard of wildcards) {
      const file = await javaWildcardType(context, wildcard.specifier, typeName);
      if (file) direct.push(...(await locationsIn(context.scopeDir, file, member)));
    }
    const sibling = join(dirname(absolutePath(context.scopeDir, context.fromPath)), `${typeName}.java`);
    if (await Bun.file(sibling).exists()) direct.push(...(await locationsIn(context.scopeDir, sibling, member)));
    out.push(...direct);
    if (direct.length === 0) {
      const property = javaPropertyOf(member);
      if (!property) continue;
      for (const wildcard of wildcards) {
        const file = await javaWildcardType(context, wildcard.specifier, typeName);
        if (file) out.push(...(await locationsIn(context.scopeDir, file, property)));
      }
      if (await Bun.file(sibling).exists()) out.push(...(await locationsIn(context.scopeDir, sibling, property)));
    }
  }
  for (const callee of calleesOf(text, receiver, position)) {
    const entry = imported(callee);
    if (entry) out.push(...(await memberInModule(context, entry.specifier, member)));
  }
  if (out.length === 0 || receiver === 'this' || receiver === 'self') {
    out.push(...(await locationsIn(context.scopeDir, absolutePath(context.scopeDir, context.fromPath), member)));
  }
  return dedupeLocations(out).slice(0, MAX_RESULTS);
}


/**
 * The JSX element whose attribute name was clicked, e.g. `Panel` in
 * `<Panel onScroll={…}>`.
 *
 * Two checks keep this from firing on comparisons and generics: the identifier
 * must be IMMEDIATELY followed by `=`, and the nearest `<` before it must open
 * a capitalised tag that has not closed yet. A lowercase tag is a DOM element;
 * its props live in lib.dom, which this workspace cannot navigate to.
 */
export function jsxAttributeElement(text: string, start: number, end: number): string | null {
  const rest = text.slice(end);
  const lineBreak = rest.indexOf('\n');
  const after = (lineBreak < 0 ? rest : rest.slice(0, lineBreak)).trimStart();
  if (!after.startsWith('=') || after.startsWith('==')) return null;
  const open = text.lastIndexOf('<', start);
  if (open < 0) return null;
  const tag = /^<([A-Z][\w$]*)/.exec(text.slice(open));
  if (!tag) return null;
  const close = text.indexOf('>', open);
  if (close >= 0 && start > close) return null;
  return tag[1];
}

/** The component's own declaration and parameter list, for a JSX prop. */
function componentParameters(text: string, element: string): { params: string; paramsStart: number } | null {
  const declaration = new RegExp(String.raw`(?:function|const|let|var)\s+${element}\b`, 'g');
  for (const match of text.matchAll(declaration)) {
    const open = text.indexOf('(', match.index);
    if (open < 0) continue;
    let depth = 0;
    let close = -1;
    for (let index = open; index < text.length; index += 1) {
      if (text[index] === '(') depth += 1;
      else if (text[index] === ')') {
        depth -= 1;
        if (depth === 0) {
          close = index;
          break;
        }
      }
    }
    if (close < 0) continue;
    return { params: text.slice(open + 1, close), paramsStart: open + 1 };
  }
  return null;
}

/** A prop named in the component's destructured parameter (`{ value, … }`). */
function destructuredProp(
  text: string,
  element: string,
  member: string,
  path: string,
): NavLocation | null {
  const found = componentParameters(text, element);
  if (!found) return null;
  const brace = found.params.indexOf('{');
  if (brace < 0) return null;
  const end = found.params.indexOf('}', brace);
  const inner = found.params.slice(brace, end < 0 ? undefined : end + 1);
  const pattern = new RegExp(String.raw`(?:^|[{,]\s*)(${member})\s*(?=[,}:])`);
  const hit = pattern.exec(inner);
  if (!hit) return null;
  const start = found.paramsStart + brace + hit.index + hit[0].lastIndexOf(member);
  const before = text.slice(0, start);
  return {
    path,
    line: before.split('\n').length,
    column: start - (before.lastIndexOf('\n') + 1) + 1,
    length: member.length,
    kind: 'variable',
  };
}

/** A JSX attribute's declaration in the component's own module. */
export async function jsxPropFallback(
  context: ResolveContext,
  text: string,
  element: string,
  member: string,
): Promise<NavLocation[]> {
  const entry = parseImports(getLanguageFromPath(context.fromPath), text).find((candidate) => candidate.local === element);
  if (!entry) return [];
  const resolver = importResolver(getLanguageFromPath(context.fromPath));
  if (!resolver) return [];
  const resolved = await resolver(entry, context);
  if (!resolved) return [];

  // The import often names a barrel; the props are written where the COMPONENT
  // is, so re-export edges of the component name are followed to it.
  const seen = new Set(resolved.files);
  let frontier = resolved.files;
  for (let hop = 0; hop <= 2 && frontier.length > 0; hop += 1) {
    const out: NavLocation[] = [];
    const next: string[] = [];
    for (const file of frontier) {
      if (!isInside(context.scopeDir, file)) continue;
      const source = await readText(file);
      if (!source) continue;
      const path = relativePath(context.scopeDir, file);
      const destructured = destructuredProp(source, element, member, path);
      if (destructured) out.push(destructured);
      out.push(
        ...memberDeclarations(source, getLanguageFromPath(path), member).map((location) => ({ ...location, path })),
      );
      if (out.length > 0) return out;

      const hopContext: ResolveContext = { ...context, fromPath: path };
      const hopResolver = importResolver(getLanguageFromPath(path));
      if (!hopResolver) continue;
      for (const edge of reexportsFor(source, element, false)) {
        const nested = await hopResolver({ local: edge.name, specifier: edge.specifier }, hopContext);
        for (const target of nested?.files ?? []) {
          if (seen.has(target)) continue;
          seen.add(target);
          next.push(target);
        }
      }
    }
    frontier = next;
  }
  return [];
}
