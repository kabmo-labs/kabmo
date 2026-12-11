/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Paths named by a freeform edit payload — the text-only argument forms omp's
 * `edit` and the codex/Claude patch tool send (`args.input`, `args.patch`,
 * `args.patchText`), where the paths appear only inside the payload.
 *
 * Dialects, each selected by its FIRST header so a body row cannot borrow
 * another format:
 *
 *   *** Begin Patch            (apply_patch)
 *   *** Update File: src/a.ts
 *   *** Add File: src/b.ts
 *   *** Delete File: src/c.ts
 *   *** Move to: src/d.ts
 *   *** End Patch
 *
 *   [PATH#TAG]                 (hashline, omp's default through 19.4.x)
 *   CUT 18.=18
 *
 *   @@:open path               (sloppy, omp's default from 19.5.0)
 *   @@:find
 *   old
 *   @@:rep
 *   new
 *
 * The old sloppy spelling `*** Edit File: path` is read too: sessions recorded
 * before 19.5.0 can still be opened. A `Move to` names the destination; the
 * source is the preceding `Update File` header, so both are returned and the
 * capture snapshots both sides.
 */

import { parseHashlinePatch } from '@kabmo-labs/kabmo-omp/session-core/hashline-patch';
import { sloppyPaths } from '@kabmo-labs/kabmo-omp/session-core/sloppy-patch';

const FILE_HEADER = /^\*\*\* (?:Update|Add|Delete) File: (.+)$/;
const EDIT_FILE_HEADER = /^\*\*\* Edit File: (.+)$/i;
const MOVE_HEADER = /^\*\*\* Move to: (.+)$/;

/** First non-blank row, the only one allowed to select a dialect. */
function firstRow(text: string): string | undefined {
  return text
    .replace(/^\uFEFF/, '')
    .split('\n')
    .find((line) => line.trim() !== '');
}

/** Paths inside the payload, in header order. */
function patchTextPaths(text: string): string[] {
  const first = firstRow(text);
  if (first === undefined) return [];
  if (first === '@@:begin' || first.startsWith('@@:open')) return sloppyPaths(text);
  if (first.startsWith('[')) return parseHashlinePatch(text).map((section) => section.path);
  const paths: string[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    const file = FILE_HEADER.exec(trimmed) ?? EDIT_FILE_HEADER.exec(trimmed);
    if (file?.[1]) paths.push(file[1].trim());
    const move = MOVE_HEADER.exec(trimmed);
    if (move?.[1]) paths.push(move[1].trim());
  }
  return paths;
}

export function patchPaths(text: string): string[] {
  return patchTextPaths(text);
}
