/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * omp's `sloppy` edit grammar — the `edit` tool's `input` argument, and the
 * default mode from omp 19.5.0. The Kabmo never applies a patch; it reads the
 * text to name the target file while the call is still streaming (omp only
 * ships the applied diff in the toolResult `details`), to show the anchor and
 * replacement rows, and to snapshot the path before the edit runs.
 *
 * Grammar, mirroring omp's native parser (`crates/edit/src/modes/sloppy`):
 *
 *   @@:begin                (optional)
 *   @@:open path
 *   @@:find
 *   literal source rows
 *   @@:rep    | @@:repn      (replace one / every match)
 *   replacement rows        (no rows deletes)
 *   @@:before | @@:after     (insert beside the anchor)
 *   inserted rows
 *   @@:end                  (optional)
 *
 * Headers start at column zero. A body row that would read as a header is
 * written with one leading backslash, which this parser removes for display.
 * A JSON-quoted path is decoded; a bare path ending in `all` is invalid (the
 * native parser refuses it), so such a section carries no path.
 */

export type SloppyAction = 'rep' | 'repn' | 'before' | 'after';

/** One `@@:find` anchor and the rows it is replaced or inserted with. */
export interface SloppyHunk {
  /** Literal old rows under `@@:find`. */
  find: string[];
  /** The action header that follows the anchor; absent while streaming. */
  action?: SloppyAction;
  /** Literal new rows after the action header. */
  body: string[];
}

export interface SloppySection {
  /** Path from the `@@:open` header, absent when it is malformed. */
  path?: string;
  hunks: SloppyHunk[];
}

/** Argument keys an omp edit payload can arrive under. */
const PATCH_KEYS = ['input', '_input', 'patch'];

type Header =
  | { kind: 'begin' }
  | { kind: 'end' }
  | { kind: 'file'; raw: string }
  | { kind: 'find' }
  | { kind: 'action'; action: SloppyAction };

/** One line as the native parser classes it. `@@:open` without a space is a
 *  file header with an empty path, which is invalid but still a header. */
function header(line: string): Header | undefined {
  if (line.startsWith('@@:')) {
    const verb = line.slice(3);
    switch (verb) {
      case 'find':
        return { kind: 'find' };
      case 'rep':
        return { kind: 'action', action: 'rep' };
      case 'repn':
        return { kind: 'action', action: 'repn' };
      case 'before':
        return { kind: 'action', action: 'before' };
      case 'after':
        return { kind: 'action', action: 'after' };
      case 'begin':
        return { kind: 'begin' };
      case 'end':
        return { kind: 'end' };
      case 'open':
        return { kind: 'file', raw: '' };
      default: {
        if (!verb.startsWith('open ')) return undefined;
        return { kind: 'file', raw: verb.slice(5).trim() };
      }
    }
  }
  const words = line.split(/\s+/);
  if (words[0] === '***' && words.length === 3) {
    return words[1].toLowerCase() === 'end' && words[2].toLowerCase() === 'patch'
      ? { kind: 'end' }
      : undefined;
  }
  return undefined;
}

/** One backslash quotes a control row, leaving other backslashes literal. */
function decodedRow(row: string): string {
  if (!row.startsWith('\\')) return row;
  const rest = row.slice(1);
  return header(rest) ? rest : row;
}

/** `@@:open` path: a JSON string, a bare path, or nothing when invalid. */
function decodePath(raw: string): string | undefined {
  if (raw.startsWith('"')) {
    try {
      const path: unknown = JSON.parse(raw);
      return typeof path === 'string' && path !== '' ? path : undefined;
    } catch {
      return undefined;
    }
  }
  if (raw === '' || raw.split(/\s+/).at(-1)?.toLowerCase() === 'all') return undefined;
  return raw;
}

/**
 * Parse a complete sloppy payload. A payload not starting (after blank lines
 * and an optional `@@:begin`) with `@@:open` is not sloppy and yields nothing,
 * so another dialect's body text never produces a bogus file.
 */
export function parseSloppyPatch(text: string): SloppySection[] {
  const lines = text.replace(/^\uFEFF/, '').split('\n').map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
  let index = 0;
  while (index < lines.length && lines[index].trim() === '') index += 1;
  if (index < lines.length && header(lines[index])?.kind === 'begin') {
    index += 1;
    while (index < lines.length && lines[index].trim() === '') index += 1;
  }
  if (index >= lines.length || header(lines[index])?.kind !== 'file') return [];

  const sections: SloppySection[] = [];
  const byPath = new Map<string, SloppySection>();
  let section: SloppySection | undefined;

  for (; index < lines.length; index += 1) {
    const line = lines[index];
    const kind = header(line);
    if (kind) {
      switch (kind.kind) {
        case 'begin':
        case 'end':
          continue;
        case 'file': {
          const path = decodePath(kind.raw);
          const seen = path === undefined ? undefined : byPath.get(path);
          if (seen) {
            section = seen;
            continue;
          }
          section = { path, hunks: [] };
          if (path !== undefined) byPath.set(path, section);
          sections.push(section);
          continue;
        }
        case 'find':
          if (!section) continue;
          section.hunks.push({ find: [], body: [] });
          continue;
        case 'action': {
          if (!section) continue;
          let hunk = section.hunks.at(-1);
          if (!hunk) {
            hunk = { find: [], body: [] };
            section.hunks.push(hunk);
          }
          hunk.action = kind.action;
          continue;
        }
      }
    }
    if (!section) continue;
    const hunk = section.hunks.at(-1);
    if (!hunk) continue;
    const row = decodedRow(line);
    if (hunk.action === undefined) hunk.find.push(row);
    else hunk.body.push(row);
  }

  return sections.filter((entry) => entry.hunks.length > 0 || entry.path !== undefined);
}

/** Sloppy patch carried by tool arguments, with its raw text for copying. */
export function sloppyPatchFromArgs(
  args: Record<string, unknown> | undefined,
): { text: string; sections: SloppySection[] } | undefined {
  if (!args) return undefined;
  for (const key of PATCH_KEYS) {
    const value = args[key];
    if (typeof value !== 'string') continue;
    const sections = parseSloppyPatch(value);
    if (sections.length > 0) return { text: value, sections };
  }
  return undefined;
}

/** Every file a sloppy payload names, for before-snapshot capture. */
export function sloppyPaths(text: string): string[] {
  const paths: string[] = [];
  for (const section of parseSloppyPatch(text)) {
    if (section.path !== undefined && !paths.includes(section.path)) paths.push(section.path);
  }
  return paths;
}

/** Target file of a sloppy patch in tool args — the card's subtitle source. */
export function sloppyTargetPath(args: Record<string, unknown> | undefined): string | undefined {
  return sloppyPatchFromArgs(args)?.sections.find((section) => section.path !== undefined)?.path;
}
