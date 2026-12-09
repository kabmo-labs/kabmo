/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Where a name is USED — the "list lain" a single declaration cannot show.
 *
 * References are a workspace-wide ripgrep, then a declaration filter: an
 * occurrence is a reference only when the same line is not a declaration of
 * that name (the outline and the local scanner already know how to tell), and
 * when the occurrence is not inside a comment or a string. An import line is a
 * reference — it is where another file names the symbol.
 *
 * Capped and honest: 50 locations, and a file that cannot be read is skipped
 * rather than reported as a false hit.
 */

import { relative, resolve } from 'node:path';
import { getLanguageFromPath } from '@/shared/lib/code/language';
import { outlineForPath } from '@/shared/lib/code/outline/extract';
import { localDeclarations } from '@/shared/lib/code/nav/local';
import { maskSource, type MaskStyle } from '@/shared/lib/code/outline/rules';
import { SCAN_BY_LANGUAGE } from '@/shared/lib/code/outline/scan';
import type { NavLocation } from '@/shared/lib/code/nav/types';
import { runRipgrep } from '@/server/lib/fs/ripgrep';
import { isInside, readText } from '@/server/lib/nav/files';
import { GLOBS_BY_LANGUAGE } from '@/server/lib/nav/implementations';

const MAX_HITS = 400;
const MAX_FILES = 80;
const MAX_LOCATIONS = 50;

const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder();

interface RawHit {
  file: string;
  line: number;
  /** Byte offset of the match inside the raw line. */
  byteStart: number;
}

function parseFrame(line: string): RawHit | null {
  if (!line.trim()) return null;
  try {
    const frame = JSON.parse(line) as {
      type?: string;
      data?: {
        path?: { text?: string };
        line_number?: number;
        submatches?: { start?: number }[];
      };
    };
    if (frame.type !== 'match') return null;
    const file = frame.data?.path?.text;
    const lineNumber = frame.data?.line_number;
    const byteStart = frame.data?.submatches?.[0]?.start;
    if (!file || typeof lineNumber !== 'number' || typeof byteStart !== 'number') return null;
    return { file, line: lineNumber, byteStart };
  } catch {
    return null;
  }
}

async function search(scopeDir: string, pattern: string, globs: string[]): Promise<RawHit[]> {
  const hits: RawHit[] = [];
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
      if (hits.length >= MAX_HITS) {
        controller.abort();
        return;
      }
      newline = buffer.indexOf('\n');
    }
  };
  const args = ['--json', '--no-ignore', '--hidden'];
  for (const glob of globs) args.push('--glob', glob);
  args.push(`--regexp=${pattern}`, '.');
  await runRipgrep(args, scopeDir, {
    signal: controller.signal,
    onStdout: consume,
    onStderr: () => undefined,
  });
  return hits;
}

/** Character column of a UTF-8 byte offset inside one raw line. */
function columnOf(rawLine: string, byteStart: number): number {
  const bytes = UTF8_ENCODER.encode(rawLine);
  return UTF8_DECODER.decode(bytes.slice(0, byteStart)).length + 1;
}

export async function resolveReferences(scopeDir: string, language: string, name: string): Promise<NavLocation[]> {
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) return [];
  const globs = GLOBS_BY_LANGUAGE[language];
  if (!globs) return [];
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hits = await search(scopeDir, String.raw`\b${escaped}\b`, globs);

  const byFile = new Map<string, RawHit[]>();
  for (const hit of hits) {
    const absolute = resolve(scopeDir, hit.file);
    if (!isInside(scopeDir, absolute)) continue;
    const list = byFile.get(absolute) ?? [];
    list.push(hit);
    byFile.set(absolute, list);
    if (byFile.size >= MAX_FILES) break;
  }

  const locations: NavLocation[] = [];
  const seen = new Set<string>();
  for (const [absolute, fileHits] of byFile) {
    const text = await readText(absolute);
    if (!text) continue;
    const path = relative(scopeDir, absolute).split('\\').join('/');
    const lines = text.split('\n');
    const languageForFile = getLanguageFromPath(path);
    const style = (SCAN_BY_LANGUAGE as Record<string, { mask?: string }>)[languageForFile]?.mask;
    const masked = style && style !== 'none' && style !== 'raw' ? maskSource(lines, style as MaskStyle) : null;
    const declared = new Set([
      ...outlineForPath(path, text).filter((symbol) => symbol.name === name).map((symbol) => symbol.line),
      ...localDeclarations(text, languageForFile, name).map((entry) => entry.line),
    ]);

    for (const hit of fileHits) {
      if (declared.has(hit.line)) continue;
      const raw = lines[hit.line - 1];
      if (raw === undefined) continue;
      const column = columnOf(raw, hit.byteStart);
      if (masked) {
        const original = raw[column - 1];
        if (original !== undefined && original !== ' ' && original !== '\t' && masked[hit.line - 1]?.[column - 1] === ' ') continue;
      }
      const key = `${path}:${hit.line}:${column}`;
      if (seen.has(key)) continue;
      seen.add(key);
      locations.push({ path, line: hit.line, column, length: name.length, kind: 'variable' });
      if (locations.length >= MAX_LOCATIONS) return locations;
    }
  }
  return locations;
}
