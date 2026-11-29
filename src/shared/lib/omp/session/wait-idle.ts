/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What a `wait` result says when it returned with nothing new.
 *
 * omp 18.17.0 removed the 30-minute cap (`WAIT_MAX_MS`) and with it the "Wait
 * limit reached" answer the `wait` card used to name. A blocking wait now
 * returns when its window elapses, and the window climbs one rung for every
 * back-to-back idle wait, restarting at the floor once the agent has done other
 * work in between. omp 19.0.0 standardized the ladder to two rungs — 5 s for a
 * first idle wait, 4 minutes for each back-to-back one — so there is no total
 * budget to count down to any more. 19.3.0 stretches the top rung to the
 * session's prompt-cache lifetime less a minute (capped at 30 minutes), so a
 * back-to-back job or service wait can report up to `30m` where it used to say
 * `4m`; this module reads whatever the sentence says.
 *
 * Neither the rung nor the streak is a field on the result: both are stated in
 * omp's prose, which is what this module parses. It lives beside `wait.ts`
 * rather than inside it because the card's parser (jobs, agents, messages) and
 * the outcomes omp words are separate subjects, and the file ceiling is real.
 *
 * 18.18.6 ends that sentence with the ladder's next rung — `No reply within
 * 5.0s; a back-to-back wait allows up to 10s.` — and words a job-timeout return
 * the same way (`No job finished within …`). The parser accepts both the old
 * period and the new semicolon, because persisted sessions carry the older
 * sentence.
 */

import { formatToolMs } from '@/shared/lib/chat/tool/labels';

/**
 * How long a blocking `wait` gives its first wake, per rung of omp's ladder.
 *
 * omp 19.0.0 cut the five-rung ladder (5 s / 10 s / 30 s / 60 s / 5 min) to two:
 * a first idle wait gets 5 s, every back-to-back one 4 minutes
 * (`WAIT_LADDER_MS` in `tools/wait.ts`). 19.1.0 skips the floor for JOB waits
 * in a top-level interactive session — an early return there can only end its
 * turn, one request more than blocking for the result — so the first job wait
 * in a Kabmo chat already reports at least the 4-minute window. 19.3.0 makes
 * the top rung a FLOOR when the prompt cache is known to live longer, capped at
 * 30 minutes. A session recorded before the pin still names the old windows, so
 * this list is a reference for the current pin only: the window a result
 * reports is always parsed from omp's sentence, never derived from the rung
 * index.
 */
export const WAIT_LADDER_MS = [5_000, 240_000] as const;

/** A span in omp's `formatDuration` spelling: `250ms`, `5.0s`, `30s`, `1m45s`, `5m`, `2h5m`. */
const OMP_DURATION = String.raw`(?:\d+d)?(?:\d+h)?(?:\d+m)?(?:[\d.]+s)?(?:\d+ms)?`;

/** `No reply within 5.0s.` (≤18.18.3) and the 18.18.6 form
 *  `No job finished within 5.0s; a back-to-back wait allows up to 10s.` */
const WAIT_WINDOW_TEXT = new RegExp(
  `^No (?:reply|job finished|service finished) within (${OMP_DURATION})(?:\\.|;)`,
  'm',
);

/** `Nothing new after 15.0s of back-to-back waits.` — appended from the SECOND
 *  consecutive idle wait, inside a `<system-notice>` block, and the only place
 *  the running streak is stated. */
const WAIT_IDLE_NOTICE = new RegExp(
  `^(?:<system-notice>\\s*)?Nothing new after (${OMP_DURATION}) of back-to-back waits\\b`,
  'm',
);

/** What one idle return says, read from omp's prose — the result carries no field
 *  for it. `windowMs` is the rung this call ran; `streakMs` the total across the
 *  consecutive idle waits that led to it. */
export interface WaitIdle {
  windowMs?: number;
  streakMs?: number;
}

/**
 * The idle return this result reports, or undefined when the wait settled
 * something.
 *
 * Text is the only signal: `{op:'wait', jobs:[]}` is what an idle return, a
 * service wake and a reply that can never arrive all answer with. omp names the
 * window in its own sentence from the FIRST rung, and from the second on it
 * appends the notice that tells the model waiting is not progress — whose span
 * is the running total, so it is read first.
 */
export function waitIdleOf(output: string | undefined): WaitIdle | undefined {
  const text = output ?? '';
  const notice = WAIT_IDLE_NOTICE.exec(text);
  if (notice) return { streakMs: parseOmpDuration(notice[1] ?? '') };
  const window = WAIT_WINDOW_TEXT.exec(text);
  if (window) return { windowMs: parseOmpDuration(window[1] ?? '') };
  return undefined;
}

/** `idle 10s` for the rung a call ran, `idle 15s total` once omp names the streak. */
export function waitIdleLabel(idle: WaitIdle): string {
  if (idle.streakMs !== undefined) return `idle ${formatToolMs(idle.streakMs)} total`;
  if (idle.windowMs !== undefined) return `idle ${formatToolMs(idle.windowMs)}`;
  return 'idle';
}

/**
 * omp's `formatDuration` (`@oh-my-pi/pi-utils`): `250ms`, `4.5s`, `1m30s`,
 * `1m`, `2h5m`. Parsed back because the notice states the window as prose.
 */
function parseOmpDuration(text: string): number | undefined {
  const trimmed = text.trim();
  const match = /^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:([\d.]+)s)?(?:(\d+)ms)?$/.exec(trimmed);
  if (!match || !trimmed) return undefined;
  const [, days, hours, minutes, seconds, millis] = match;
  const total =
    Number(days ?? 0) * 86_400_000 +
    Number(hours ?? 0) * 3_600_000 +
    Number(minutes ?? 0) * 60_000 +
    Number(seconds ?? 0) * 1000 +
    Number(millis ?? 0);
  return Number.isFinite(total) && total > 0 ? total : undefined;
}
