/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The identifier under a click, and whether that click landed on code at all.
 *
 * The chain is what makes one click answerable in every language the editor
 * opens: `models.User`, `App\Service::run`, `$this->user` and `crate::models::User`
 * all name a module part and a symbol part, and the resolver needs the FIRST
 * segment to find the import while the menu title is the LAST one.
 *
 * Positions are 1-based lines and columns because that is what the reveal store
 * and the outline already speak; the caller converts from the document offset
 * CodeMirror hands back.
 */

import { maskSource, type MaskStyle } from '@/shared/lib/code/outline/rules';
import { SCAN_BY_LANGUAGE } from '@/shared/lib/code/outline/scan';

/** A character that may appear inside an identifier, `$` included (PHP). */
const WORD = /[A-Za-z0-9_$]/;

/** The longest first, so `::` is not read as two empty segments. */
const SEPARATORS = ['::', '->', '.', '\\'] as const;

/**
 * Words that are never a declaration to navigate to.
 *
 * `const` is an identifier-shaped run of characters and an outline never
 * contains it; underlining it would promise a jump that cannot exist. Only a
 * BARE word is checked — `obj.type` and `pkg.func` are real members.
 */
const RESERVED: Record<string, true> = {
  const: true, let: true, var: true, function: true, class: true, interface: true, type: true, enum: true,
  import: true, export: true, from: true, as: true, return: true, if: true, else: true, for: true, while: true,
  do: true, switch: true, case: true, break: true, continue: true, new: true, await: true, async: true,
  def: true, fn: true, func: true, struct: true, trait: true, impl: true, mod: true, use: true, pub: true,
  package: true, namespace: true, public: true, private: true, protected: true, static: true, final: true,
  abstract: true, void: true, int: true, long: true, float: true, double: true, boolean: true, bool: true,
  char: true, byte: true, string: true, true: true, false: true, null: true, nil: true, None: true, True: true,
  False: true, this: true, self: true, super: true, extends: true, implements: true, throws: true, try: true,
  catch: true, finally: true, throw: true, yield: true, with: true, in: true, is: true, not: true, and: true,
  or: true,
};

export interface IdentifierAt {
  /** The segment the pointer was actually on. */
  name: string;
  /** Every segment of the chain, outermost first. */
  chain: string[];
  /** Index of `name` inside `chain`. */
  index: number;
  /** Start offset of `name` inside the text the call was given. */
  start: number;
  /** End offset (exclusive) of `name`. */
  end: number;
}

function expandLeft(text: string, from: number): number {
  let start = from;
  while (start > 0 && WORD.test(text[start - 1])) start -= 1;
  return start;
}

function expandRight(text: string, from: number): number {
  let end = from;
  while (end < text.length && WORD.test(text[end])) end += 1;
  return end;
}

/** A separator ENDING at `at`, or null. */
function separatorBefore(text: string, at: number): string | null {
  for (const separator of SEPARATORS) {
    const start = at - separator.length;
    if (start >= 0 && text.startsWith(separator, start)) return separator;
  }
  return null;
}

/** A separator STARTING at `at`, or null. */
function separatorAfter(text: string, at: number): string | null {
  for (const separator of SEPARATORS) {
    if (text.startsWith(separator, at)) return separator;
  }
  return null;
}

/**
 * The identifier chain the offset sits in, or null for whitespace, punctuation
 * and a bare separator.
 *
 * `a.b` clicked on `b` answers `{ name: 'b', chain: ['a','b'], index: 1 }`;
 * clicked on `a` it answers `index: 0`. A click one character past the end of a
 * word is treated as that word, which is where the pointer usually lands.
 */
export function identifierAt(text: string, offset: number): IdentifierAt | null {
  if (!text) return null;
  let at = Math.min(Math.max(offset, 0), text.length - 1);
  if (!WORD.test(text[at])) {
    // One character past a word is still a click on that word; a click ON a
    // separator is not (the chain has no single identifier to navigate to).
    const onSeparator = SEPARATORS.some((separator) => text.startsWith(separator, at));
    if (onSeparator || at === 0 || !WORD.test(text[at - 1])) return null;
    at -= 1;
  }

  const nameStart = expandLeft(text, at);
  const nameEnd = expandRight(text, at + 1);
  const name = text.slice(nameStart, nameEnd);
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) return null;

  const chain = [name];
  // Left: separators, then words, repeatedly (`a::b::name`).
  let start = nameStart;
  let index = 0;
  for (;;) {
    const separator = separatorBefore(text, start);
    if (separator === null) break;
    const partEnd = start - separator.length;
    const partStart = expandLeft(text, partEnd);
    if (partStart === partEnd) break;
    const part = text.slice(partStart, partEnd);
    if (!/^[A-Za-z_$][\w$]*$/.test(part)) break;
    chain.unshift(part);
    index += 1;
    start = partStart;
  }

  // Right: the same walk, so a click on the module part still carries the name.
  let end = nameEnd;
  for (;;) {
    const separator = separatorAfter(text, end);
    if (separator === null) break;
    const partStart = end + separator.length;
    const partEnd = expandRight(text, partStart);
    if (partEnd === partStart) break;
    const part = text.slice(partStart, partEnd);
    if (!/^[A-Za-z_$][\w$]*$/.test(part)) break;
    chain.push(part);
    end = partEnd;
  }

  if (chain.length === 1 && RESERVED[name]) return null;
  return { name, chain, index, start: nameStart, end: nameEnd };
}

/**
 * Whether the offset is inside a comment or a string literal.
 *
 * The mask is the outline's own (`maskSource`): a comment or a literal has
 * every column blanked to a space while the line's length and columns are
 * preserved. A real space cannot be told apart, but an identifier never is one.
 */
export function isMaskedOffset(text: string, offset: number, language: string): boolean {
  if (!text) return true;
  const spec = (SCAN_BY_LANGUAGE as Record<string, { mask?: string }>)[language];
  const style = spec?.mask;
  if (!style || style === 'none' || style === 'raw') return false;

  const at = Math.min(Math.max(offset, 0), text.length - 1);
  const before = text.slice(0, at);
  const line = before.split('\n').length - 1;
  const column = at - (before.lastIndexOf('\n') + 1);
  const lines = text.split('\n');
  const original = lines[line]?.[column];
  if (original === undefined) return true;
  if (original === ' ' || original === '\t') return false;
  const masked = maskSource(lines, style as MaskStyle)[line]?.[column];
  return masked === ' ';
}

/**
 * Languages whose syntax names an implementation explicitly.
 *
 * Go is deliberately absent: an interface is satisfied implicitly, so a
 * heuristic list would be a guess wearing a definition's clothes.
 */
const IMPLEMENTATION_SYNTAX: Record<string, true> = {
  typescript: true,
  tsx: true,
  javascript: true,
  jsx: true,
  java: true,
  php: true,
  rust: true,
  // Python has no `implements`; a subclass is the honest equivalent and is
  // named by `class X(Base)`.
  python: true,
};

export function languageSupportsImplementations(language: string): boolean {
  return IMPLEMENTATION_SYNTAX[language] === true;
}

/**
 * Kinds that can have implementations: an interface, a trait, or a class with
 * subclasses. A function or a constant has none, and offering the search there
 * is how the menu answered "No implementations found." for a function.
 */
const IMPLEMENTATION_KINDS: Record<string, true> = {
  interface: true,
  class: true,
  trait: true,
};

export function kindSupportsImplementations(kind: string | null | undefined): boolean {
  return kind !== null && kind !== undefined && IMPLEMENTATION_KINDS[kind] === true;
}

/**
 * What an implementation search should ask for, or null when the symbol cannot
 * have one.
 *
 * A method is implemented through the TYPE it belongs to, so the request names
 * the enclosing interface and carries the method as a member to find inside the
 * implementing classes.
 */
export function implementationTarget(symbol: {
  kind: string | null;
  identifier: string;
  enclosing: string | null;
}): { name: string; member?: string } | null {
  if (kindSupportsImplementations(symbol.kind)) return { name: symbol.identifier };
  if (symbol.kind === 'method' && symbol.enclosing) return { name: symbol.enclosing, member: symbol.identifier };
  return null;
}

