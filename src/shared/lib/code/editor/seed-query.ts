/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The query a find bar opens with: the selection, when it is usable.
 *
 * A seeded query must be one line of real text, like VS Code's. Seeding a
 * multi-line selection would turn the find field into a paragraph and the
 * match list into one unwieldy range.
 */
export function seedQuery(
  text: string,
  selection: { start: number; end: number } | null,
): string | null {
  if (!selection || selection.start === selection.end) return null;
  const selected = text.slice(selection.start, selection.end);
  if (!selected || selected.includes('\n') || selected.length > 200) return null;
  return selected;
}
