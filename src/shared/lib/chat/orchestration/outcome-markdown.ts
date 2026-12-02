/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A child-outcome notice as Markdown for the timeline's system-notice card.
 *
 * The outcome travels as an envelope because the server has no other channel
 * into a coordinator's transcript; the client used to draw it as its own card
 * with one box per worker. The operator asked for one system notice instead, so
 * this module turns the entries back into the text that card renders: a first
 * line that survives in the collapsed header, and a Markdown body for the
 * report itself (a worker's final message is already Markdown).
 */

import {
  parseChildOutcomeNotice,
  type ChildOutcomeEntry,
} from '@kabmo-labs/kabmo-app-contracts/notice';

const STATUS_LABEL: Record<ChildOutcomeEntry['status'], string> = {
  completed: 'Completed',
  failed: 'Failed',
  interrupted: 'Interrupted',
};

/** The collapsed line answers "which worker, and did it work" without a click;
 *  a failure carries its reason because "failed" alone makes the reader open
 *  the card to learn whether it matters. */
function headlineOf(entry: ChildOutcomeEntry): string {
  const name = entry.title?.trim() || entry.sessionId;
  if (entry.status === 'completed') return `${name} — ${STATUS_LABEL.completed}`;
  const reason = entry.failure?.trim() || (entry.status === 'interrupted' ? 'The run was interrupted.' : 'No reason given.');
  return `${name} — ${STATUS_LABEL[entry.status]}: ${reason}`;
}

function detailOf(entry: ChildOutcomeEntry): string {
  if (entry.status === 'completed') return entry.output?.trim() || 'No final output was recorded.';
  return entry.failure?.trim() || 'The worker gave no reason.';
}

/** The notice text `SystemNotice` renders: first line is its subtitle, the rest
 *  is Markdown shown when the card opens. */
export function childOutcomeMarkdown(body: string): string {
  const entries = parseChildOutcomeNotice(body);
  if (entries.length === 0) return 'No outcome recorded.';

  if (entries.length === 1) {
    const entry = entries[0] as ChildOutcomeEntry;
    return [
      headlineOf(entry),
      '',
      `**Session** \`${entry.sessionId}\``,
      '',
      detailOf(entry),
    ].join('\n');
  }

  const failed = entries.filter((entry) => entry.status !== 'completed').length;
  const summary = failed > 0
    ? `${entries.length} workers · ${failed} failed`
    : `${entries.length} workers`;
  const sections = entries.map((entry) =>
    [
      `### ${headlineOf(entry)}`,
      '',
      `**Session** \`${entry.sessionId}\``,
      '',
      detailOf(entry),
    ].join('\n'),
  );
  return [summary, '', sections.join('\n\n---\n\n')].join('\n');
}
