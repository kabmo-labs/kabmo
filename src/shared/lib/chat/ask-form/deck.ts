/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * `<booldeck>` deck collection for the `ask` form parser (`walker.ts`): each
 * nested `<card name="…">` becomes a `card` field whose verdict submits as a
 * boolean. Split out of the walker at the 350-line ceiling.
 */

import type { DraftField } from '@/shared/lib/chat/ask-form/fields';
import type { WalkContext } from '@/shared/lib/chat/ask-form/walker';
import { flush } from '@/shared/lib/chat/ask-form/walker';
import { BLOCK, HEADING, matchingClose, oneLine, textOf } from '@/shared/lib/chat/ask-form/tokens';

/** A card carries its question in the caption it was collected with. */
export function addCardField(ctx: WalkContext, field: DraftField): void {
  ctx.fields.push(field);
}

function sideLabel(attrs: Record<string, string>, name: 'yes' | 'no'): string | undefined {
  const label = oneLine(attrs[name] ?? '');
  return label ? label : undefined;
}

/**
 * One `<booldeck>` deck (omp 19.4.0): each nested `<card name="…">` becomes a
 * `card` field. The side labels resolve per-card over the deck's over
 * `Yes`/`No`. The card's question is its first text block (omp's
 * `cardQuestion`); later blocks are context, not the question.
 */
export function addDeck(ctx: WalkContext, deckAttrs: Record<string, string>, start: number, close: number): void {
  const deckYes = sideLabel(deckAttrs, 'yes');
  const deckNo = sideLabel(deckAttrs, 'no');
  for (let index = start; index <= close; index += 1) {
    const token = ctx.tokens[index];
    if (token.kind !== 'open' || token.tag !== 'card' || token.selfClosing) continue;
    const cardClose = Math.min(matchingClose(ctx.tokens, index, 'card'), close);
    // The surrounding caption must not leak into the card.
    const outerCaption = ctx.caption;
    ctx.caption = '';
    flush(ctx);
    let cardCaption = '';
    for (let at = index + 1; at <= cardClose; at += 1) {
      const inner = ctx.tokens[at];
      const innerTag = inner.kind === 'open' ? inner.tag : '';
      if (innerTag !== '' && !innerTag.startsWith('/') && (BLOCK[innerTag] || HEADING[innerTag])) {
        const blockClose = Math.min(matchingClose(ctx.tokens, at, innerTag), cardClose);
        const text = oneLine(textOf(ctx.tokens, at + 1, blockClose));
        if (text) {
          cardCaption = text;
          break;
        }
      }
      if (inner.kind === 'text' && oneLine(inner.text)) {
        cardCaption = oneLine(inner.text);
        break;
      }
    }
    ctx.inline = '';
    ctx.caption = outerCaption;
    addCardField(ctx, {
      name: token.attrs.name ?? '',
      kind: 'card',
      multi: false,
      select: false,
      label: '',
      options: [],
      value: '',
      multiline: false,
      caption: cardCaption,
      section: ctx.section,
      required: false,
      yes: sideLabel(token.attrs, 'yes') ?? deckYes ?? 'Yes',
      no: sideLabel(token.attrs, 'no') ?? deckNo ?? 'No',
    });
    index = cardClose;
  }
}
