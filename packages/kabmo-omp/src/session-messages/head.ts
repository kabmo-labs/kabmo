/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The session's HEAD: its display title and its `type:"session"` header.
 *
 * Both live in the first few hundred bytes of the JSONL, but the chat loader
 * used to read the same window twice — once for the title (`loadSessionTitle`,
 * 32 KiB) and once for the header timestamp (`readRawHeaderLine`, 4.3 KiB).
 * One bounded read now answers both.
 */

import { parseJsonlLenient } from '@kabmo-labs/kabmo-omp/session-core/jsonl';
import { operatorTitleFromEntry } from '@kabmo-labs/kabmo-omp/operator-title';
import { isRecord } from '@kabmo-labs/kabmo-guards';

/** The window that covers the header, the title slot and the `session_init` task. */
const SESSION_HEAD_BYTES = 32 * 1024;

export interface SessionHead {
  /** The display title, when the slot/header/init/opening turn carries one. */
  title?: string;
  /** The first `type:"session"` record, when the head window covers it. */
  header?: Record<string, unknown>;
}

/**
 * Read the title and header from one bounded slice.
 *
 * Deliberately NO size guard: the title slot and header live in the first few
 * hundred bytes, and a file-size refusal on top of the 32 KiB window only
 * discarded titles that were sitting right there (measured: an 11 MB session
 * reported `title: undefined` while its slot held the real name).
 */
export async function loadSessionHead(filePath: string): Promise<SessionHead> {
  try {
    const head = await Bun.file(filePath).slice(0, SESSION_HEAD_BYTES).text();
    const records = parseJsonlLenient<Record<string, unknown>>(head);
    return {
      title: titleFromRecords(records),
      header: records.find((record) => record?.type === 'session'),
    };
  } catch {
    return {};
  }
}

/** Derive the display title from the JSONL header/title slot (cheap read). */
export async function loadSessionTitle(filePath: string): Promise<string | undefined> {
  return (await loadSessionHead(filePath)).title;
}

/** The title precedence omp's own session list applies, in one place. */
function titleFromRecords(records: Record<string, unknown>[]): string | undefined {
  const first = records[0];
  if (first?.type === 'title' && typeof first.title === 'string' && first.title.trim()) {
    return first.title.trim();
  }
  const header = records.find((r) => r?.type === 'session');
  if (typeof header?.title === 'string' && header.title.trim()) {
    return header.title.trim();
  }
  // Fallback: extract from session_init task
  const init = records.find((r) => r?.type === 'session_init');
  if (init && typeof init.task === 'string' && init.task.trim()) {
    const taskLines = init.task.trim().split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('Complete assignment'));
    if (taskLines.length > 0) {
      return taskLines[0].slice(0, 60);
    }
  }
  // Fallback: the operator's opening turn — a `user` message, or the
  // `/skill:<name> <args>` chip a skill turn stands for. One rule for the
  // header, the sidebar row and the timeline bubble, so the three cannot
  // disagree about what a session is called.
  for (const record of records) {
    if (!isRecord(record)) continue;
    const operator = operatorTitleFromEntry(record);
    if (!operator) continue;
    const lines = operator.trim().split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('Complete assignment'));
    if (lines.length > 0) return lines[0].slice(0, 60);
  }
  return undefined;
}
