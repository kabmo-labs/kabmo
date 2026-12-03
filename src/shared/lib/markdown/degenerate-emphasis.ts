/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Heal a thought that decorates EVERY word with `**`.
 *
 * CommonMark pairs an emphasis delimiter only when the closing run is
 * right-flanking — the character before `**` must not be whitespace. A model
 * that emits `**It **is **a **public` closes every run with a space in front
 * of it, so marked prints those runs literally and the reader sees
 * `**It **is ...`; only balanced phrases such as `**1179**` ever become bold.
 * Measured on a real make.fun session thought: 271 `**` runs in the source,
 * 5 closed `<strong>` elements in the output.
 *
 * This is a reading rule for agent output, not a markdown feature:
 *  - the heal is paragraph-scoped, and a paragraph needs
 *    {@link DEGENERATE_RUNS} space-closed runs before any delimiter is touched,
 *    so ordinary emphasis (`**bold**`, whose closer sits directly after the
 *    word) is never a candidate;
 *  - a triggered paragraph loses its `**` runs wholesale — stripping only the
 *    space-closed half leaves stray closers (`copy**`) behind;
 *  - inline code spans and fenced blocks are left byte-identical, because
 *    `src/**\/*.ts` in prose is a glob, not decoration.
 *
 * It removes delimiters the author never closed; it never invents emphasis.
 * The words and punctuation stay as written, and Copy still holds the raw
 * source.
 */

/** `**text **` — text followed by whitespace before the next `**` run. Never a
 *  valid closer under CommonMark, and the signature of the per-word pattern. */
const SPACE_CLOSED_RUN = /\*\*(?=\S)[^*\n]*? \*\*/g;

/** Space-closed runs one paragraph must carry before it is read as decoration. */
const DEGENERATE_RUNS = 3;

/** The start of a fenced code block; fences are copy, never prose. */
const FENCE_LINE = /^[ \t]{0,3}(?:`{3,}|~{3,})/;

export function healDegenerateEmphasis(source: string): string {
  if (!source.includes('**')) return source;

  const out: string[] = [];
  let paragraph: string[] = [];
  let inFence = false;

  const flush = () => {
    if (paragraph.length === 0) return;
    out.push(healParagraph(paragraph.join('\n')));
    paragraph = [];
  };

  for (const line of source.split('\n')) {
    if (FENCE_LINE.test(line)) {
      flush();
      inFence = !inFence;
      out.push(line);
      continue;
    }
    if (inFence) {
      out.push(line);
      continue;
    }
    // A blank line closes the paragraph and is kept byte-identical, so the
    // render's own block spacing is untouched.
    if (line.trim() === '') {
      flush();
      out.push(line);
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return out.join('\n');
}

function healParagraph(paragraph: string): string {
  // Backtick-delimited spans are code: odd segments after the split.
  const segments = paragraph.split('`');
  let runs = 0;
  for (let index = 0; index < segments.length; index += 2) {
    runs += segments[index].match(SPACE_CLOSED_RUN)?.length ?? 0;
  }
  if (runs < DEGENERATE_RUNS) return paragraph;
  return segments
    .map((segment, index) => (index % 2 === 1 ? segment : segment.replace(/\*\*/g, '')))
    .join('`');
}
