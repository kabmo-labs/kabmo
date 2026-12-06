/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Whether an event on a clickable SURFACE came from a control INSIDE it.
 *
 * A card or a table row makes the whole surface a target, so a button in its
 * content bubbles its click to the surface too: pressing "archive" on a card
 * also opened the card, and a row's trailing action ran the row's own action.
 * The guard is shared rather than written twice because the set of controls is
 * the part that has to stay complete.
 *
 * A plain `<span>` inside the surface is NOT a control: it has no handler of its
 * own, so the surface is the thing that was clicked.
 */

const NESTED_CONTROLS =
  'a[href],button,input,select,textarea,label,[role="button"],[role="link"],[contenteditable="true"]';

export function fromNestedControl(event: Event): boolean {
  const target = event.target;
  const surface = event.currentTarget;
  if (!(target instanceof Element) || !(surface instanceof Element) || target === surface) return false;
  const control = target.closest(NESTED_CONTROLS);
  return control !== null && control !== surface;
}

/** A keyboard event that began on a child control, not on the surface itself. */
export function keyFromNestedControl(event: Event): boolean {
  return event.target !== event.currentTarget;
}
