/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one wording every tool render style uses for its expand control.
 *
 * `chat.e2e.ts` collects the transcript's tool rows by
 * `[aria-label^="Expand "]` and requires each to name its tool, and
 * `mobile.e2e.ts` / `tool-diff-scroll.e2e.ts` click `/^Expand Bash/` and
 * `/^Expand Edit/`. A style that invented its own wording would read as a card
 * with no title, so the builder lives here and every style — the card included
 * — calls it.
 */

/**
 * The accessible name's subject budget.
 *
 * The VISIBLE subject is not capped: the row clips it with CSS so the ellipsis
 * lands at the row's edge. The label is read, not laid out, so a long command
 * is bounded here — a `bash` call can name a whole inline script, and a screen
 * reader should not spell all of it.
 */
const MAX_LABEL_SUBJECT = 80;

function labelSubject(subtitle: string): string {
  return subtitle.length > MAX_LABEL_SUBJECT
    ? `${subtitle.slice(0, MAX_LABEL_SUBJECT - 1)}…`
    : subtitle;
}

export function toolToggleLabel(title: string, subtitle: string | undefined, isExpanded: boolean): string {
  return `${isExpanded ? 'Collapse' : 'Expand'} ${title}${subtitle ? ` — ${labelSubject(subtitle)}` : ''}`;
}
