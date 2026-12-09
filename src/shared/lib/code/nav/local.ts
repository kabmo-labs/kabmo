/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Declarations the outline does not carry, in the file that is already open.
 *
 * A click on a local variable (`const count = …`, `let mut total`, `$name`)
 * must land somewhere, and an outline reports only file-level declarations and
 * class members. These rules are deliberately unanchored and name-scoped: the
 * scan only runs for the identifier under the pointer, so it is a handful of
 * regexes per line, not a second parse.
 *
 * A rule that matches a USE rather than a declaration is a wrong jump, so the
 * Java and PHP entries require a declaration's own prefix (`public static …`,
 * `private … $`) instead of accepting a bare `name(`.
 */

import { maskSource, type MaskStyle } from '@/shared/lib/code/outline/rules';
import { SCAN_BY_LANGUAGE } from '@/shared/lib/code/outline/scan';
import type { OutlineKind } from '@/shared/lib/code/outline/types';
import type { NavLocation } from '@/shared/lib/code/nav/types';

interface LocalRule {
  kind: OutlineKind;
  /** Must contain exactly one capture group: the name. */
  re: RegExp;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function rulesFor(language: string, name: string): LocalRule[] {
  const n = escapeRegExp(name);
  switch (language) {
    case 'typescript':
    case 'tsx':
    case 'javascript':
    case 'jsx':
      return [
        { kind: 'class', re: new RegExp(String.raw`\bclass\s+(${n})\b`, 'd') },
        { kind: 'interface', re: new RegExp(String.raw`\binterface\s+(${n})\b`, 'd') },
        { kind: 'type', re: new RegExp(String.raw`\btype\s+(${n})\b`, 'd') },
        { kind: 'enum', re: new RegExp(String.raw`\benum\s+(${n})\b`, 'd') },
        { kind: 'function', re: new RegExp(String.raw`\b(?:async\s+)?function\s+(${n})\b`, 'd') },
        { kind: 'constant', re: new RegExp(String.raw`\b(?:const|let|var)\s+(${n})\b`, 'd') },
      ];
    case 'python':
      return [
        { kind: 'class', re: new RegExp(String.raw`^[ \t]*class\s+(${n})\b`, 'd') },
        { kind: 'function', re: new RegExp(String.raw`^[ \t]*(?:async\s+)?def\s+(${n})\b`, 'd') },
        { kind: 'variable', re: new RegExp(String.raw`^[ \t]*(${n})\s*(?::[^=\n]+)?=`, 'd') },
      ];
    case 'go':
      return [
        { kind: 'struct', re: new RegExp(String.raw`\btype\s+(${n})\s+struct\b`, 'd') },
        { kind: 'interface', re: new RegExp(String.raw`\btype\s+(${n})\s+interface\b`, 'd') },
        { kind: 'type', re: new RegExp(String.raw`\btype\s+(${n})\b`, 'd') },
        { kind: 'method', re: new RegExp(String.raw`\bfunc\s+\([^)]*\)\s*(${n})\b`, 'd') },
        { kind: 'function', re: new RegExp(String.raw`\bfunc\s+(${n})\b`, 'd') },
        { kind: 'constant', re: new RegExp(String.raw`\b(?:var|const)\s+(${n})\b`, 'd') },
      ];
    case 'java':
      return [
        { kind: 'class', re: new RegExp(String.raw`\b(?:class|record)\s+(${n})\b`, 'd') },
        { kind: 'interface', re: new RegExp(String.raw`\binterface\s+(${n})\b`, 'd') },
        { kind: 'enum', re: new RegExp(String.raw`\benum\s+(${n})\b`, 'd') },
        {
          kind: 'method',
          re: new RegExp(
            String.raw`\b(?:public|private|protected|static|final|abstract|synchronized)\s+(?:[\w<>[\],.?\s]+\s+)?(${n})\s*\(`,
            'd',
          ),
        },
        {
          kind: 'variable',
          re: new RegExp(String.raw`\b(?:public|private|protected|static|final)\s+[\w<>[\],.?]+\s+(${n})\s*[=;]`, 'd'),
        },
      ];
    case 'php':
      return [
        { kind: 'class', re: new RegExp(String.raw`\b(?:class|enum)\s+(${n})\b`, 'd') },
        { kind: 'interface', re: new RegExp(String.raw`\binterface\s+(${n})\b`, 'd') },
        { kind: 'trait', re: new RegExp(String.raw`\btrait\s+(${n})\b`, 'd') },
        { kind: 'function', re: new RegExp(String.raw`\bfunction\s+&?(${n})\b`, 'd') },
        { kind: 'constant', re: new RegExp(String.raw`\bconst\s+(${n})\b`, 'd') },
        {
          kind: 'variable',
          re: new RegExp(String.raw`\b(?:public|protected|private|static|readonly|var)\s+(?:[\w\\|?]+\s+)?\$(${n})\b`, 'd'),
        },
      ];
    case 'rust':
      return [
        { kind: 'struct', re: new RegExp(String.raw`\bstruct\s+(${n})\b`, 'd') },
        { kind: 'enum', re: new RegExp(String.raw`\benum\s+(${n})\b`, 'd') },
        { kind: 'trait', re: new RegExp(String.raw`\btrait\s+(${n})\b`, 'd') },
        { kind: 'type', re: new RegExp(String.raw`\btype\s+(${n})\b`, 'd') },
        { kind: 'module', re: new RegExp(String.raw`\bmod\s+(${n})\b`, 'd') },
        { kind: 'function', re: new RegExp(String.raw`\bfn\s+(${n})\b`, 'd') },
        { kind: 'constant', re: new RegExp(String.raw`\b(?:const|static)\s+(${n})\b`, 'd') },
        { kind: 'variable', re: new RegExp(String.raw`\blet\s+(?:mut\s+)?(${n})\b`, 'd') },
      ];
    default:
      return [];
  }
}

/**
 * Declarations of `name` in `text`, one-based, capped at 20.
 *
 * Comments and strings are blanked first — a `def run()` inside a docstring is
 * a mention, not a definition — using the same mask the outline's language spec
 * names.
 */
export function localDeclarations(text: string, language: string, name: string): NavLocation[] {
  const rules = rulesFor(language, name);
  if (rules.length === 0 || !/^[A-Za-z_$][\w$]*$/.test(name)) return [];
  const spec = (SCAN_BY_LANGUAGE as Record<string, { mask?: string }>)[language];
  const style = spec?.mask;
  const lines = text.split('\n');
  const masked = style && style !== 'none' && style !== 'raw' ? maskSource(lines, style as MaskStyle) : lines;

  const out: NavLocation[] = [];
  const seen = new Set<string>();
  /**
   * A multi-line import list is not code: `  type BtwLifecycleHost,` reads as a
   * type declaration to a name-scoped regex and was offered as the definition
   * IN THE FILE THAT IMPORTS IT — which also made the symbol's kind `type` and
   * hid its implementations.
   */
  let inImport = false;
  for (let index = 0; index < masked.length; index += 1) {
    const line = masked[index];
    const trimmed = line.trim();
    if (inImport) {
      if (/from\s+['"]/.test(trimmed) || trimmed.endsWith(';')) inImport = false;
      continue;
    }
    if (/^import\b/.test(trimmed)) {
      // A side-effect import is complete on its own line; only a list opener
      // (`import {`) leaves the statement open.
      if (!/from\s+['"]/.test(trimmed) && !trimmed.endsWith(';')) inImport = true;
      continue;
    }
    if (/^export\s+(?:type\s+)?[{*]/.test(trimmed)) {
      if (!/from\s+['"]/.test(trimmed)) inImport = true;
      continue;
    }
    if (!line.includes(name)) continue;
    for (const rule of rules) {
      const match = rule.re.exec(line);
      if (!match) continue;
      const start = match.indices?.[1]?.[0];
      if (start === undefined) continue;
      const key = `${index + 1}:${start}:${rule.kind}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ path: '', line: index + 1, column: start + 1, length: name.length, kind: rule.kind });
      if (out.length >= 20) return out;
      // The first matching rule wins: `type X struct` must be a struct, not
      // also a type, and a method must not also be a function.
      break;
    }
  }
  return out;
}
