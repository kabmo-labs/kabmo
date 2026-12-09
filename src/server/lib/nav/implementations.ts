/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * "Which declarations implement this name?" — by syntax, and only where syntax
 * spells an implementation out.
 *
 * TypeScript, Java and PHP say `implements`/`extends`; Rust says `impl Trait
 * for Type`; Python names a base class in the class header. Go has none of
 * these (an interface is satisfied implicitly), so it is answered
 * `supported: false` rather than with a guess.
 *
 * A ripgrep hit is a CANDIDATE, not an answer: the line is then looked up in
 * the same outline the editor draws, which drops a mention inside a comment or
 * a string and yields the declaration's own column.
 */

import { relative, resolve } from 'node:path';
import { getLanguageFromPath } from '@/shared/lib/code/language';
import { outlineForPath } from '@/shared/lib/code/outline/extract';
import { memberDeclarations } from '@/shared/lib/code/nav/member';
import { languageSupportsImplementations } from '@/shared/lib/code/nav/identifier';
import type { NavImplementationResult, NavLocation } from '@/shared/lib/code/nav/types';
import { runRipgrep } from '@/server/lib/fs/ripgrep';
import { isInside, readText } from '@/server/lib/nav/files';

const MAX_MATCHES = 200;
const MAX_FILES = 40;
const MAX_LOCATIONS = 30;

export const GLOBS_BY_LANGUAGE: Record<string, string[]> = {
  typescript: ['*.ts', '*.tsx'],
  tsx: ['*.ts', '*.tsx'],
  javascript: ['*.js', '*.jsx', '*.mjs', '*.cjs'],
  jsx: ['*.js', '*.jsx', '*.mjs', '*.cjs'],
  java: ['*.java'],
  php: ['*.php'],
  rust: ['*.rs'],
  python: ['*.py'],
};

function patternFor(language: string, name: string): string | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  switch (language) {
    case 'typescript':
    case 'tsx':
    case 'javascript':
    case 'jsx':
      // The clause, not the token after the keyword: `implements A, B` names
      // the second interface after a comma, and `extends` lists do the same.
      return String.raw`\b(?:implements|extends)\b[^\n{;]*\b${escaped}\b`;
    case 'java':
    case 'php':
      return String.raw`\b(?:implements|extends)\b[^\n{;]*\b${escaped}\b`;
    case 'rust':
      return String.raw`\bimpl(?:<[^>]*>)?\s+[^\n{;]*?\b${escaped}\b`;
    case 'python':
      return String.raw`^[ \t]*class\s+\w+\s*\([^)]*\b${escaped}\b`;
    default:
      return null;
  }
}

interface SearchHit {
  file: string;
  line: number;
}

function parseFrame(line: string): SearchHit | null {
  if (!line.trim()) return null;
  try {
    const frame = JSON.parse(line) as {
      type?: string;
      data?: { path?: { text?: string }; line_number?: number };
    };
    if (frame.type !== 'match') return null;
    const file = frame.data?.path?.text;
    const lineNumber = frame.data?.line_number;
    if (!file || typeof lineNumber !== 'number') return null;
    return { file, line: lineNumber };
  } catch {
    return null;
  }
}

async function search(cwd: string, pattern: string, globs: string[]): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  const controller = new AbortController();
  const decoder = new TextDecoder();
  let buffer = '';
  const consume = (chunk: Uint8Array) => {
    buffer += decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      const hit = parseFrame(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      if (hit) hits.push(hit);
      if (hits.length >= MAX_MATCHES) {
        controller.abort();
        return;
      }
      newline = buffer.indexOf('\n');
    }
  };
  const args = ['--json', '--no-ignore', '--hidden'];
  for (const glob of globs) args.push('--glob', glob);
  args.push(`--regexp=${pattern}`, '.');
  await runRipgrep(args, cwd, {
    signal: controller.signal,
    onStdout: consume,
    onStderr: () => undefined,
  });
  return hits;
}

export async function resolveImplementations(
  scopeDir: string,
  language: string,
  name: string,
  member?: string | null,
): Promise<NavImplementationResult> {
  if (!languageSupportsImplementations(language)) return { supported: false, locations: [] };
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) return { supported: false, locations: [] };
  const pattern = patternFor(language, name);
  const globs = GLOBS_BY_LANGUAGE[language];
  if (!pattern || !globs) return { supported: false, locations: [] };

  const hits = await search(scopeDir, pattern, globs);
  const byFile = new Map<string, Set<number>>();
  for (const hit of hits) {
    const absolute = resolve(scopeDir, hit.file);
    if (!isInside(scopeDir, absolute)) continue;
    const set = byFile.get(absolute) ?? new Set<number>();
    set.add(hit.line);
    byFile.set(absolute, set);
    if (byFile.size >= MAX_FILES) break;
  }

  const locations: NavLocation[] = [];
  for (const [absolute, lines] of byFile) {
    const text = await readText(absolute);
    if (!text) continue;
    const path = relative(scopeDir, absolute).split('\\').join('/');
    // An interface METHOD is implemented by the same method in each
    // implementing type, not by the type's name.
    if (member) {
      const found = memberDeclarations(text, getLanguageFromPath(path), member).map((entry) => ({ ...entry, path }));
      if (found.length > 0) {
        locations.push(...found);
        if (locations.length >= MAX_LOCATIONS) break;
        continue;
      }
    }
    for (const symbol of outlineForPath(path, text)) {
      if (!lines.has(symbol.line) || symbol.name === name) continue;
      locations.push({ path, line: symbol.line, column: symbol.column, length: symbol.name.length, kind: symbol.kind });
      if (locations.length >= MAX_LOCATIONS) break;
    }
    if (locations.length >= MAX_LOCATIONS) break;
  }

  return { supported: true, locations };
}
