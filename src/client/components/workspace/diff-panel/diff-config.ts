/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What both merge shapes are built with: the diff config, and the collapsed
 * stretches.
 *
 * `@codemirror/merge`'s `defaultDiffConfig` is `{ scanLimit: 500 }`, and that
 * limit answers a question about CHARACTERS, not about changes. The package
 * halves it internally, so once the range between the first and last changed
 * character is longer than `250 * 64` (16 000 characters) it stops looking and
 * reports the whole range as one rewrite. Measured on a 5 000-line file whose
 * only changes were five lines 1 000 lines apart: the default reported
 * **4 001** changed lines, while the same pair with no limit reported **5** in
 * 40 ms. That is the "diff is thousands of lines for a five-line edit" bug the
 * panel showed wherever the changes sat far apart.
 *
 * So `scanLimit` is removed rather than raised — any fixed character budget
 * brings the same lie back on a bigger file — and `timeout` is the only guard
 * left. It bounds the pathological pair (27 000 lines with 540 scattered edits:
 * 12.5 s precise, 2.4 s when it fell back at 100 ms, same counts either way)
 * without coarsening the ordinary one, and even a 1 ms budget kept the counts
 * exact in the same measurement: the fallback still hunts for shared lines.
 */

import type { DiffConfig } from '@codemirror/merge';

/** What the toolbar shows; `diff` collapses the unchanged stretches. */
export type CollapseMode = 'diff' | 'full';

/** The collapsed-stretch settings: git's own `-U3` shape, plus a minimum. */
const COLLAPSE = { margin: 3, minSize: 4 } as const;

/** What `collapseUnchanged` is given, or `undefined` for the full file. */
export function collapseConfig(collapse: CollapseMode): { margin: number; minSize: number } | undefined {
  return collapse === 'diff' ? COLLAPSE : undefined;
}

/** The diff both merge shapes build their chunks with. See the header. */
export const PANEL_DIFF_CONFIG: DiffConfig = { timeout: 250 };
