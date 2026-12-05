/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's stretched layout — what "bigger" means on each layout.
 *
 * One control, two answers, and the difference is the LAYOUT, not a size:
 *
 *  - **Mobile** takes the whole viewport. The chat is a single column there and
 *    the composer already owns the bottom of it, so stretching it can only
 *    cover the transcript — and that is the point: a phone keyboard plus a
 *    docked 68px box is a four-line window onto a prompt that is often longer.
 *    The card is `fixed inset-0` at `z-40`, which keeps every dialog ABOVE it
 *    (extension/ask `z-50`, goal and undo modals `z-[60]`, plan review
 *    `z-[70]`, toasts `z-[200]`) — a stretched composer that covered a blocking
 *    dialog would make the agent's question unanswerable.
 *  - **Desktop** grows IN PLACE. The chat panel is a column beside the editor
 *    and the right panel, so a full-screen composer would hide the conversation
 *    the prompt is being written against. The textarea grows to a share of the
 *    viewport and the card keeps the width its dock already gives it (which is
 *    the panel's own width, up to the dock's cap) — proportional, not full
 *    screen.
 *
 * Three smaller decisions ride along, and each is why this is a module rather
 * than a ternary in the component:
 *
 *  - **The popup flips over the draft on mobile.** `ComposerPicker` opens
 *    UPWARD (`bottom-full`) because a docked composer has the whole chat above
 *    it. A full-height composer does not: its top edge is the screen's top, so
 *    an upward popup would be drawn off the viewport with nothing to scroll
 *    back. Over the top of the draft is the only placement with room.
 *  - **The keyboard lift beats the home indicator.** Mobile browsers do not
 *    shrink the layout viewport for the soft keyboard, so a bottom-anchored
 *    card keeps its bottom edge under the keys — including the toolbar and the
 *    Send button, and a phone has no hardware Enter to fall back on. The lift
 *    is the panel's own overlap with the visible area (`useKeyboardInset`),
 *    applied as padding; with no keyboard the padding is the home indicator's
 *    inset instead.
 *  - **A send collapses the stretch, on BOTH layouts, and only a DISPATCHED
 *    send does.** The stretched composer covers the transcript on a phone and
 *    covers a third of the conversation on a desktop, so it returns to the dock
 *    once the prompt is on its way — but the collapse is driven by the send
 *    pipeline's own `onSent`, never by the click: a Send press that dispatched
 *    nothing (an empty draft, an attachment whose read produced no body) must
 *    leave the box exactly where the user put it, or a refused send would look
 *    like a successful one. Escape collapses either layout too, from a document
 *    listener, so the popup's own Escape handling cannot trap the user.
 */

import type { CSSProperties } from 'preact';
import { SAFE_BOTTOM } from '@/client/lib/ui/safe-area';
import type { ComposerPickerPlacement } from '@/client/components/common/ComposerPicker';

export type ComposerVariant = 'desktop' | 'mobile';

export interface ComposerExpansionInput {
  variant: ComposerVariant;
  expanded: boolean;
  /** Whether a file drag currently hovers the composer (the frame's border). */
  isDragging: boolean;
  /**
   * The soft keyboard's overlap with the viewport's bottom edge, in px, from
   * `useKeyboardInset`. 0 when there is no keyboard (or no `visualViewport`).
   */
  keyboardInset: number;
}

export interface ComposerExpansion {
  /** Frame classes for the card: border, radius, background, elevation. */
  cardClass: string;
  /**
   * The card's POSITION, and it is a field of its own because Tailwind's
   * position utilities are ordered `static, fixed, absolute, relative, sticky`
   * — so a `relative` left in the base class list WINS over a `fixed` added
   * later, whatever order they are written in. Measured: the phone card stayed
   * in the dock with `position: relative` and the `fixed inset-0` ignored.
   */
  cardPositionClass: string;
  /** Classes ADDED to the card's own layout (`@container flex …`). */
  cardLayoutClass: string;
  /** The textarea's size classes for this state. */
  textareaClass: string;
  /** Classes for the textarea's WRAPPER — the element the popup anchors to. */
  wrapperClass: string;
  pickerPlacement: ComposerPickerPlacement;
  /** Inline style for the card; undefined when there is nothing to apply. */
  style: CSSProperties | undefined;
}

export function composerExpansion({
  variant,
  expanded,
  isDragging,
  keyboardInset,
}: ComposerExpansionInput): ComposerExpansion {
  const mobile = variant === 'mobile';
  // Same frame as a tool card (`ToolCardShell`): `rounded-xl`, `border-ink/10`
  // on `bg-paper`, darkening to `ink/20` under the pointer — the composer is a
  // card in the same transcript, so it must not be a smaller, differently
  // coloured one. `focus-within` is the composer's own analogue of the card's
  // hover, since the interactive surface is the textarea inside it.
  const border = isDragging
    ? 'border-ink/40'
    : 'border-ink/10 hover:border-ink/20 focus-within:border-ink/30';

  if (!expanded) {
    return {
      cardClass: `border rounded-xl bg-paper shadow-sm ${border}`,
      // `z-30`, not a bare `relative`. The dock's generating indicator is a
      // SIBLING above this card, and its spun mark (`.generating-mark-ring`,
      // `animate-spin`) is promoted to a compositor layer that painted ABOVE
      // the open `@` popover even though the popover is `z-50`: measured with
      // the `glass` composer style in Chromium at 1440×900, the list covered
      // the indicator's text while its 16px ring sat on the last option's row.
      // A sibling can only be outranked by the ancestor's stacking level, and
      // containing the mark (`relative z-0` on the indicator) did NOT fix it.
      // 30 rather than 10 because the transcript's scroll-to-bottom chip is
      // `z-20`; at 10 the chip would paint over the popup instead.
      cardPositionClass: 'relative z-30',
      cardLayoutClass: '',
      // The phone's compact state does not render a textarea at all (see
      // `ChatInput`), so there is no size to return here. The class below is
      // what a DOCKED composer uses; compact is decided one level up, by
      // whether the element exists.
      // Same type as the transcript it sits under: `text-[13px] leading-relaxed`
      // is what every message row uses, so a draft reads at the size of the
      // conversation it is replying to. `composer-type` carries the iOS guard —
      // see the rule in tailwind.css, where a sub-16px control would make
      // Safari zoom the page on focus.
      //
      // The `min-h-*` is the floor `useAutoGrow` measures against and the class
      // is what the box renders at when the draft is empty (an inline height of
      // a bare line box would otherwise shrink it to its padding). There is NO
      // `max-h-*` on either layout: the ceiling is the hook's own
      // `CHAT_COMPOSER_MAX_LINES` lines, resolved against this element's line
      // box — a px cap would be a different number of lines on iOS, where the
      // same textarea renders at 16px.
      textareaClass: mobile
        ? 'px-3 py-3 text-[13px] leading-relaxed composer-type min-h-[68px]'
        : 'px-3 py-3 text-[13px] leading-relaxed composer-type min-h-[80px]',
      wrapperClass: '',
      pickerPlacement: 'up',
      style: undefined,
    };
  }

  if (mobile) {
    return {
      // `border-0`, not `border-transparent`: the collapsed frame's
      // `focus-within:border-ink` only sets the border COLOUR, so a transparent
      // border would come back as an ink hairline around the screen the moment
      // the textarea takes focus — which is the state this opens in.
      cardClass: 'border-0 rounded-none bg-paper shadow-none',
      cardPositionClass: 'fixed inset-0 z-40',
      cardLayoutClass: '',
      textareaClass: 'h-full px-3 py-3 text-[13px] leading-relaxed composer-type',
      wrapperClass: 'flex-1 min-h-0',
      pickerPlacement: 'over',
      style: {
        paddingTop: 'env(safe-area-inset-top, 0px)',
        // The keyboard's overlap is measured, so it is exact; the indicator's
        // inset is only a fallback for the no-keyboard state.
        paddingBottom: keyboardInset > 0 ? `${keyboardInset}px` : SAFE_BOTTOM,
      },
    };
  }

  return {
    cardClass: `border rounded-xl bg-paper shadow-md ${border}`,
    // Same stacking level as the docked card — see the note there: the open
    // popover must outrank the generating indicator's composited ring, and the
    // transcript's scroll chip (z-20) must stay below it.
    cardPositionClass: 'relative z-30',
    cardLayoutClass: '',
    // A share of the viewport, not of the panel: the dock sits at the bottom of
    // a column whose height is the window's, so this is the same proportion at
    // any panel width. It is a `min-h`, so the box is exactly this tall until
    // the content scrolls inside it.
    textareaClass: 'px-3 py-3 text-sm min-h-[38vh]',
    wrapperClass: '',
    pickerPlacement: 'up',
    style: undefined,
  };
}
