/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Pure helpers for omp's `ask` tool: read the questions it asked and pair the
 * per-question dialogs omp raises for them back to the question they belong to.
 * The answers live in `ask-results.ts`.
 *
 * TWO payload shapes reach this file. Since 18.18.3 the tool takes ONE
 * `{ html }` form (`ask-form/` parses it into questions) and the RPC host
 * walks its named fields one dialog at a time — a `select`/`input`/`editor`
 * per field, with the question as its title. Before that, the tool took
 * `questions[]`, and a host that opted in with `set_ask_dialog` got every
 * question in ONE `method:"ask"` frame matched by question ids. Persisted
 * sessions keep the old shape, so both are still read; `set_ask_dialog` now
 * only reaches extensions and omp's ratchet, not this tool.
 *
 * The title pairing is load-bearing: omp decorates a select's title with a
 * `(2 selected) ` prefix and a ` (2/3)` progress suffix, and a rejected text
 * answer re-asks as `question (Enter a number)`. What is left is what lets the
 * inline card put each frame back on the question it asked.
 */

import type { ToolCallData } from '@/shared/types';
import type { ExtensionUiDialogRequest } from '@kabmo-labs/kabmo-chat/contracts/agent';
import { parseAskForm } from '@/shared/lib/chat/ask-form';
import type { AskOption, AskQuestion } from '@/shared/lib/chat/ask-form/types';

/** The free-text escape hatch omp appends to every question's option list. */
const OTHER_OPTION = /^other\b/i;
/** Trailing ` (2/3)` omp adds while looping over several questions. */
const PROGRESS_SUFFIX = /\s+\(\d+\s*\/\s*\d+\)$/;
/** Leading `(2 selected) ` omp prepends to a multi-select question's title. */
const SELECTED_COUNT_PREFIX = /^\(\d+\s+selected\)\s*/;

/** True for the literal "Other (type your own)" row, which is a prompt to type
 *  an answer rather than an answer itself. */
export function isOtherOption(label: string): boolean {
  return OTHER_OPTION.test(label.trim());
}

/** Normalized question text, with the decorations omp adds to a live dialog
 *  title stripped, so a frame can be matched against the question that raised it. */
export function normalizeAskText(value: string): string {
  return value
    .replace(SELECTED_COUNT_PREFIX, '')
    .replace(PROGRESS_SUFFIX, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Index of the question a dialog title names.
 *
 * Exact after the decorations are stripped, else the longest question the
 * title starts with followed by ` (` — the shape omp's field-by-field walk
 * uses for a rejected text answer (`question (Enter a number)`). Longest wins
 * so `Pick a colour (light)` is not captured by an `Pick a colour` beside it.
 *
 * A prefixed match is the other half: omp titles a field with its CONTEXT (the
 * text between the previous control and this one) followed by the question, so
 * a form with an explanatory paragraph before a field asked
 * `paragraph question` and matched nothing. That frame then reached the
 * modal — the reported "question 2 opens as a dialog" — because the per-field
 * walk claims by title and a context block is common. Matching the suffix
 * keeps the frame on its card.
 */
export function askQuestionForTitle(questions: AskQuestion[], title: unknown): number {
  if (typeof title !== 'string') return -1;
  const needle = normalizeAskText(title);
  if (!needle) return -1;
  let best = -1;
  let longest = 0;
  for (let index = 0; index < questions.length; index += 1) {
    const candidate = normalizeAskText(questions[index].question);
    if (!candidate || candidate.length <= longest) continue;
    // Exact, omp's rejected-answer suffix, a context PREFIX, or both at once.
    if (
      needle === candidate ||
      needle.startsWith(`${candidate} (`) ||
      needle.endsWith(` ${candidate}`) ||
      needle.includes(` ${candidate} (`)
    ) {
      best = index;
      longest = candidate.length;
    }
  }
  return best;
}

function readOption(raw: unknown): AskOption | null {
  if (typeof raw === 'string') {
    const label = raw.trim();
    return label ? { label } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const label = typeof record.label === 'string' ? record.label.trim() : '';
  if (!label) return null;
  return {
    label,
    description: typeof record.description === 'string' ? record.description : undefined,
    preview: typeof record.preview === 'string' ? record.preview : undefined,
    ...(record.checked === true ? { checked: true } : {}),
  };
}

/** True for a tool call whose question an ask frame may answer. */
export function isAskToolCall(tool: ToolCallData): boolean {
  const name = typeof tool.name === 'string' && tool.name ? tool.name : tool.type;
  return name === 'ask' || tool.title === 'ask' || isExternalAskTool(tool);
}

/** The names non-omp ACP adapters use for their own ask tool. The panel table
 *  maps every one to the ask card; the raw name is kept so the card knows the
 *  harness exposes no dialog and cannot be waited on. */
const EXTERNAL_ASK_NAMES: Readonly<Record<string, true>> = {
  ask_question: true,
  question: true,
  askuserquestion: true,
  ask_user: true,
  ask_user_question: true,
  request_user_input: true,
};

/** True when this call is an ACP agent's own ask, not omp's `ask`. */
export function isExternalAskTool(tool: ToolCallData): boolean {
  const name = typeof tool.name === 'string' && tool.name ? tool.name : '';
  return EXTERNAL_ASK_NAMES[name.toLowerCase()] === true;
}

/**
 * Index of the question a dialog's OPTION LIST names, when its title does not.
 *
 * omp titles a per-field dialog with the question it derived, and Kabmo derives
 * that text from the same form — but the two parsers can disagree on a shape
 * neither was written for, and a title that matches nothing used to hand the
 * frame to the modal. The offered rows are the same list either way, so they
 * are the fallback key: the question's own options (minus the synthetic
 * "Other" row) must be exactly the rows the dialog offers (minus omp's "Other"
 * and multi-select "Done" rows), and there must be at least two of them.
 *
 * A question with ONE row is the exception that needs the same key: a single
 * checkbox has no `Other` row and no second label to make a set, and a
 * context-prefixed title (see `askQuestionForTitle`) used to leave it as the
 * only question with no claim at all. The exact single label is still specific
 * enough to identify it among the open ask's own questions.
 */
export function askQuestionForOptions(questions: AskQuestion[], options: unknown): number {
  if (!Array.isArray(options)) return -1;
  const offered = new Set(
    options
      .filter((option): option is string => typeof option === 'string')
      .map(normalizeAskText)
      .filter((label) => label && !isOtherOption(label) && !/done selecting$/.test(label)),
  );
  if (offered.size === 0) return -1;
  let best = -1;
  for (let index = 0; index < questions.length; index += 1) {
    const labels = questions[index].options
      .map((option) => normalizeAskText(option.label))
      .filter((label) => label && !isOtherOption(label));
    if (labels.length !== offered.size) continue;
    if (labels.length < 2 && questions[index].options.length !== 1) continue;
    if (labels.every((label) => offered.has(label))) best = index;
  }
  return best;
}

/**
 * Index of the question a per-field dialog belongs to: its title first, then
 * its rows. Both keys are the ones omp and Kabmo must agree on, and a caller
 * that only wants "does this frame belong to this ask" gets one answer.
 */
export function askQuestionForFrame(questions: AskQuestion[], frame: ExtensionUiDialogRequest): number {
  const byTitle = askQuestionForTitle(questions, frame.title);
  if (byTitle !== -1) return byTitle;
  return askQuestionForOptions(questions, frame.options);
}

/**
 * True when a dialog title shares a distinctive word with the question.
 *
 * The last-resort owner of a field dialog is the only open ask, but that must
 * not swallow an extension picker that happens to arrive while the agent is
 * blocked. Titles that share no content word with any question are treated as
 * someone else's dialog; the words are long enough (`length > 3`) that `the`,
 * `a` or punctuation cannot make a match.
 */
export function askQuestionSharesText(questions: AskQuestion[], title: unknown): boolean {
  if (typeof title !== 'string') return false;
  const needle = normalizeAskText(title);
  if (!needle) return false;
  return questions.some((question) =>
    normalizeAskText(question.question)
      .split(' ')
      .some((word) => word.length > 3 && needle.includes(word)),
  );
}

/**
 * True for an ask omp has given up on — its dialog was withdrawn (a validation
 * failure, an abort), so no live frame can belong to it and its card renders no
 * control. Deliberately NOT `success`: a session reloaded mid-ask reads its
 * still-blocking call back from the JSONL as `success`, since omp writes no
 * result until the question is answered, and that card must stay answerable.
 *
 * Two modules must agree on this (the frame-ownership split and the card
 * itself), which is why it is not an inline comparison at either.
 */
export function isAskSettled(tool: ToolCallData): boolean {
  return tool.status === 'error' || tool.status === 'aborted' || tool.status === 'skipped';
}

/**
 * The questions of an `ask` tool call: parsed from its `html` form (18.18.3+),
 * else from the `questions` array an older call carried. Empty when the tool is
 * not an ask call or its arguments were truncated — callers fall back to the
 * raw arguments/output rendering in that case.
 */
export function parseAskQuestions(tool: ToolCallData): AskQuestion[] {
  const input = tool.input;
  const record = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : null;
  if (record && typeof record.html === 'string') {
    const fromForm = parseAskForm(record.html);
    if (fromForm.length > 0) return fromForm;
  }
  const raw = record && Array.isArray(record.questions) ? record.questions : [];
  const questions: AskQuestion[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const question = entry as Record<string, unknown>;
    const text = typeof question.question === 'string' ? question.question.trim() : '';
    if (!text) continue;
    questions.push({
      id: typeof question.id === 'string' ? question.id : undefined,
      header: typeof question.header === 'string' && question.header.trim() ? question.header.trim() : undefined,
      question: text,
      options: Array.isArray(question.options)
        ? question.options.map(readOption).filter((option): option is AskOption => option !== null)
        : [],
      // claude's AskUserQuestion spells the flag `multiSelect`, antigravity
      // `is_multi_select`; omp spells it `multi`.
      multi: question.multi === true || question.multiSelect === true || question.is_multi_select === true,
      recommended: typeof question.recommended === 'number' ? question.recommended : undefined,
      kind: 'choice',
    });
  }

  // A non-omp adapter may spell one question as a single object rather than
  // an array. That shape never means anything for omp's own `ask` (the legacy
  // single-question payload is deliberately ignored), so it is read only for
  // the external names — the difference between a question card and raw JSON.
  if (questions.length === 0 && record && isExternalAskTool(tool)) {
    const text = typeof record.question === 'string' ? record.question.trim() : '';
    const options = Array.isArray(record.options)
      ? record.options
      : Array.isArray(record.choices) ? record.choices : [];
    if (text) {
      questions.push({
        id: typeof record.id === 'string' ? record.id : undefined,
        header: typeof record.header === 'string' && record.header.trim() ? record.header.trim() : undefined,
        question: text,
        options: options.map(readOption).filter((option): option is AskOption => option !== null),
        multi: record.multi === true || record.multiSelect === true || record.is_multi_select === true,
        kind: 'choice',
      });
    }
  }

  return questions;
}

/**
 * Bucket the ask's dialogs by question index.
 *
 * Assignment follows omp's own order rather than pure title matching: a frame
 * whose title names a question moves the cursor onto it, and any other frame
 * (the `editor`/`input` dialog omp opens after "Other (type your own)") belongs
 * to whichever question was last named. A title that names an EARLIER question
 * is ignored — omp walks the questions forward and never re-asks one, so a
 * repeat can only be a multi-select re-render of the question already in hand.
 */
export function groupAskFrames(
  questions: AskQuestion[],
  frames: ExtensionUiDialogRequest[],
): ExtensionUiDialogRequest[][] {
  const groups = questions.map((): ExtensionUiDialogRequest[] => []);
  if (questions.length === 0) return groups;

  let cursor = 0;
  for (const frame of frames) {
    const index = askQuestionForTitle(questions, frame.title);
    if (index > cursor) {
      cursor = index;
    } else if (
      index === -1 &&
      frame.method === 'select' &&
      groups[cursor].some((held) => held.method === 'select') &&
      cursor + 1 < groups.length
    ) {
      // Title matching is the authority, but a question is asked by exactly one
      // `select` — a second one that matches nothing is the NEXT question with
      // decorations this build does not know about, not a repeat.
      cursor += 1;
    }
    groups[cursor].push(frame);
  }

  return groups;
}
