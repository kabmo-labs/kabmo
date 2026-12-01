/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Reads the HTML `<form>` omp's `ask` tool takes since 18.18.3.
 *
 * The tool used to take `questions[]`; it now takes one `{ html }` string and
 * the RPC host walks the form's named controls one dialog at a time. Kabmo
 * draws every question of the call at once, so it needs the same list omp
 * derived: the field's own text, else the sentence right before it, else its
 * `<fieldset>` legend, else a lone option's label, else the control name, plus
 * the option rows and the free-text "Other" row omp appends. This mirrors
 * `fieldQuestions`/`formAnswers` in omp's `pi-tui` (`html-form/data.ts`), which
 * the browser cannot import.
 *
 * The parser is deliberately small: agent-written forms use labels, fieldsets,
 * paragraphs, selects and plain inputs. Anything it cannot read degrades to the
 * control's `name`, never to a blank card. The walk itself lives in
 * `walker.ts`; this module only owns the entry and the turn from drafts to
 * questions (`fields.ts`).
 */

import { toQuestions, type DraftField } from '@/shared/lib/chat/ask-form/fields';
import { readLabelTargets } from '@/shared/lib/chat/ask-form/labels';
import { flush, walk, type WalkContext } from '@/shared/lib/chat/ask-form/walker';
import { tokenize } from '@/shared/lib/chat/ask-form/tokens';
import type { AskQuestion } from '@/shared/lib/chat/ask-form/types';

/** Fields of one form, in document order, with the question text omp derives. */
export function parseAskForm(html: string): AskQuestion[] {
  if (!html.trim()) return [];
  const form = /<form\b[^>]*>([\s\S]*)<\/form>/i.exec(html);
  const tokens = tokenize(form ? form[1] : html);
  const ctx: WalkContext = {
    tokens,
    labelFor: readLabelTargets(tokens),
    fields: [],
    groups: new Map<string, DraftField>(),
    section: '',
    caption: '',
    inline: '',
  };
  walk(ctx, 0, tokens.length, undefined, 0);
  flush(ctx);
  return toQuestions(ctx.fields);
}
