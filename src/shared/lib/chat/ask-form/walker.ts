/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The token walker for the `ask` form parser (`index.ts`): walks one `<form>`
 * in document order and collects the field drafts `fields.ts` turns into
 * questions. Everything mutated lives in one context object, so the walk,
 * the control collectors and the `<booldeck>` deck share it.
 */

import type { DraftField, DraftOption } from '@/shared/lib/chat/ask-form/fields';
import { addDeck } from '@/shared/lib/chat/ask-form/deck';
import { IGNORED_INPUTS } from '@/shared/lib/chat/ask-form/labels';
import {
  BLOCK,
  findChild,
  hasControl,
  HEADING,
  matchingClose,
  nameLabel,
  oneLine,
  SKIPPED,
  textOf,
  type Token,
} from '@/shared/lib/chat/ask-form/tokens';

/** Everything the walk mutates while it collects one form. */
export interface WalkContext {
  tokens: Token[];
  labelFor: Map<string, string>;
  fields: DraftField[];
  groups: Map<string, DraftField>;
  section: string;
  caption: string;
  inline: string;
}

/** Flush the pending inline run into the caption (one text block at a time). */
export function flush(ctx: WalkContext): void {
  const text = oneLine(ctx.inline);
  ctx.inline = '';
  if (text) ctx.caption = text;
}

/**
 * Add one field draft. The text block immediately before a control is its
 * caption (omp's `fieldQuestions`), so the pending inline run must be flushed
 * BEFORE the field is built — flushing after left `<span>Which?</span><select>`
 * with the control's own name as its question.
 */
export function addField(ctx: WalkContext, field: DraftField): void {
  flush(ctx);
  field.caption = ctx.caption;
  ctx.fields.push(field);
  ctx.caption = '';
}


function controlLabel(ctx: WalkContext, attrs: Record<string, string>, wrapping: string | undefined): string {
  const own = wrapping !== undefined ? oneLine(wrapping) : '';
  if (own) return own;
  const detached = attrs.id ? ctx.labelFor.get(attrs.id) : undefined;
  return detached ? oneLine(detached) : '';
}

function addInput(ctx: WalkContext, attrs: Record<string, string>, wrapping: string | undefined): void {
  const type = (attrs.type ?? 'text').toLowerCase();
  if (IGNORED_INPUTS[type]) return;
  const name = attrs.name ?? '';
  if (type === 'radio' || type === 'checkbox') {
    const value = attrs.value ?? 'on';
    const option: DraftOption = {
      value,
      // omp's fallback is the RAW `value` attribute, else the name — not the
      // `on` default a valueless checkbox submits. Using `on` made a lone
      // checkbox's question "on" while omp's dialog title was its name.
      label: controlLabel(ctx, attrs, wrapping) || attrs.value || name,
      checked: 'checked' in attrs,
      disabled: 'disabled' in attrs,
    };
    const key = `${type}\u0000${name}`;
    const group = ctx.groups.get(key);
    if (group) {
      group.options.push(option);
      // omp does the same (`group.field.required ||= required`): one member of
      // the group marking it required makes the whole group required. Since
      // 19.2.0 that only labels the group — a submission without a pick is
      // accepted, and the model gets the rest of the form.
      group.required ||= 'required' in attrs;
      return;
    }
    const field: DraftField = {
      name,
      kind: 'choice',
      multi: type === 'checkbox',
      select: false,
      label: '',
      options: [option],
      value: '',
      multiline: false,
      caption: ctx.caption,
      section: ctx.section,
      required: 'required' in attrs,
    };
    ctx.groups.set(key, field);
    addField(ctx, field);
    return;
  }
  addField(ctx, {
    name,
    kind: 'text',
    multi: false,
    select: false,
    label: controlLabel(ctx, attrs, wrapping) || nameLabel(name),
    options: [],
    value: attrs.value ?? '',
    multiline: false,
    caption: ctx.caption,
    section: ctx.section,
    required: 'required' in attrs,
  });
}

function addSelect(ctx: WalkContext, attrs: Record<string, string>, inner: Token[], wrapping: string | undefined): void {
  const options: DraftOption[] = [];
  for (let index = 0; index < inner.length; index += 1) {
    const token = inner[index];
    if (token.kind !== 'open' || token.tag !== 'option') continue;
    const end = token.selfClosing ? index + 1 : matchingClose(inner, index, 'option');
    const text = textOf(inner, index + 1, end);
    options.push({
      value: token.attrs.value ?? text,
      label: text,
      checked: 'selected' in token.attrs,
      disabled: 'disabled' in token.attrs,
    });
    index = end;
  }
  const multi = 'multiple' in attrs;
  if (!multi && options.length > 0 && !options.some((option) => option.checked)) {
    const first = options.find((option) => !option.disabled);
    if (first) first.checked = true;
  }
  addField(ctx, {
    name: attrs.name ?? '',
    kind: 'choice',
    multi,
    select: true,
    label: controlLabel(ctx, attrs, wrapping),
    options,
    value: '',
    multiline: false,
    caption: ctx.caption,
    section: ctx.section,
    required: 'required' in attrs,
  });
}

/**
 * Walk a token range. `quiet` is a `<label>` that wraps controls: its text is
 * the control's LABEL (already passed as `wrapping`), never a block of the
 * form, so it must not caption the field it names.
 */
/** A `<fieldset>`: its legend titles the section at the top level. */
function walkFieldset(
  ctx: WalkContext,
  start: number,
  close: number,
  wrapping: string | undefined,
  depth: number,
  quiet: boolean,
): void {
  const legendAt = findChild(ctx.tokens, start, close, 'legend');
  if (depth === 0 && !quiet) {
    // omp starts a NEW section at a top-level fieldset: the blocks before
    // it (a `<p>` caption included) do not reach the fields inside, which
    // borrow the legend instead. Keeping the caption made a form's
    // explanatory paragraph caption the first field — and since that
    // paragraph is not the title omp shows, the live dialog could not be
    // matched back to the question.
    ctx.caption = '';
    ctx.section = legendAt === -1 ? '' : textOf(ctx.tokens, legendAt + 1, matchingClose(ctx.tokens, legendAt, 'legend'));
    if (legendAt === -1) {
      walk(ctx, start, close, wrapping, depth + 1);
    } else {
      walk(ctx, start, legendAt, wrapping, depth + 1);
      walk(ctx, matchingClose(ctx.tokens, legendAt, 'legend') + 1, close, wrapping, depth + 1);
    }
    ctx.section = '';
  } else {
    walk(ctx, start, close, wrapping, depth + 1, quiet);
  }
}

export function walk(
  ctx: WalkContext,
  start: number,
  end: number,
  wrapping: string | undefined,
  depth: number,
  quiet = false,
): void {
  const settle = () => {
    if (!quiet) flush(ctx);
  };

  for (let index = start; index < end; index += 1) {
    const token = ctx.tokens[index];
    if (token.kind === 'text') {
      if (!quiet) ctx.inline += token.text;
      continue;
    }
    const tag = token.tag;
    if (tag.startsWith('/')) {
      if (BLOCK[tag.slice(1)] || HEADING[tag.slice(1)] || tag === '/legend' || tag === '/pre' || tag === '/table') {
        settle();
      }
      continue;
    }
    if (token.selfClosing) {
      if (tag === 'br' && !quiet) ctx.inline += '\n';
      else if (tag === 'hr') settle();
      else if (tag === 'input') addInput(ctx, token.attrs, wrapping);
      continue;
    }
    // An unclosed tag (`<span class="truncate">` written literally inside a
    // code span) has no `</span>`; `matchingClose` then answers the end of the
    // document, and walking to it re-walked every field after the enclosing
    // block — the same question appeared twice and the frame could not be
    // placed. Clamp to the range this walk owns.
    const close = Math.min(matchingClose(ctx.tokens, index, tag), end);
    if (SKIPPED[tag]) {
      index = close;
      continue;
    }
    if (tag === 'label') {
      const target = token.attrs.for;
      if (target && ctx.labelFor.has(target)) {
        index = close;
        continue;
      }
      walk(ctx, index + 1, close, textOf(ctx.tokens, index + 1, close), depth, true);
      index = close;
      continue;
    }
    if (tag === 'fieldset') {
      settle();
      walkFieldset(ctx, index + 1, close, wrapping, depth, quiet);
      settle();
      index = close;
      continue;
    }
    if (tag === 'legend' || HEADING[tag]) {
      settle();
      walk(ctx, index + 1, close, wrapping, depth, quiet);
      settle();
      index = close;
      continue;
    }
    if (BLOCK[tag]) {
      settle();
      walk(ctx, index + 1, close, wrapping, depth, quiet);
      settle();
      index = close;
      continue;
    }
    // A `<table>` of controls (a decision matrix) is LAYOUT: omp walks it, so
    // the row's text captions the control and the field survives. Treating
    // every table as prose dropped the fields entirely, and a tool call whose
    // questions never parsed cannot claim its dialogs — the whole ask fell to
    // the modal.
    if (tag === 'table') {
      settle();
      if (hasControl(ctx.tokens, index + 1, close)) walk(ctx, index + 1, close, wrapping, depth, quiet);
      else if (!quiet) ctx.caption = '';
      settle();
      index = close;
      continue;
    }
    if (tag === 'ul' || tag === 'ol' || tag === 'pre') {
      settle();
      // A list of controls is layout; any other list is a block, which clears
      // the caption the next field would otherwise borrow.
      if ((tag === 'ul' || tag === 'ol') && hasControl(ctx.tokens, index + 1, close)) {
        walk(ctx, index + 1, close, wrapping, depth, quiet);
      } else if (!quiet) {
        ctx.caption = '';
      }
      settle();
      index = close;
      continue;
    }
    // Cell boundaries separate one cell's text from the next; without them
    // every cell in a row ran together into one caption.
    if (tag === 'td' || tag === 'th' || tag === 'tr') {
      settle();
      walk(ctx, index + 1, close, wrapping, depth, quiet);
      settle();
      index = close;
      continue;
    }
    if (tag === 'input') {
      addInput(ctx, token.attrs, wrapping);
      continue;
    }
    if (tag === 'select') {
      addSelect(ctx, token.attrs, ctx.tokens.slice(index + 1, close), wrapping);
      index = close;
      continue;
    }
    if (tag === 'booldeck') {
      addDeck(ctx, token.attrs, index + 1, close);
      index = close;
      continue;
    }
    if (tag === 'card') {
      // A card outside a deck carries nothing omp would answer: its name
      // has no deck to submit into, so it is not a question.
      index = close;
      continue;
    }
    if (tag === 'textarea') {
      addField(ctx, {
        name: token.attrs.name ?? '',
        kind: 'text',
        multi: false,
        select: false,
        label: controlLabel(ctx, token.attrs, wrapping) || nameLabel(token.attrs.name ?? ''),
        options: [],
        value: textOf(ctx.tokens, index + 1, close),
        multiline: true,
        caption: ctx.caption,
        section: ctx.section,
        required: 'required' in token.attrs,
      });
      index = close;
      continue;
    }
    if (tag === 'img') {
      settle();
      if (!quiet) ctx.caption = '';
      continue;
    }
    // Inline markup (`code`, `strong`, `em`, `a`, `span`, …): keep its text.
    walk(ctx, index + 1, close, wrapping, depth, quiet);
    index = close;
  }
}
