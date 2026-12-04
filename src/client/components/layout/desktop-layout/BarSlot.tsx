/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The space a column's top bar occupies while the bar itself is not drawn.
 *
 * A rail-only column still starts BELOW the title row: the rail is the panel's
 * navigation, not a replacement for the bar above it. The slot carries the
 * bar's own box (`data-float-bar` in `floating.css`: height, margins and the
 * column's width inset) and is invisible, so the card below lines up exactly
 * with the open column's card instead of reaching up into the title row.
 */

export function BarSlot() {
  return <div data-float-bar="slot" aria-hidden="true" className="invisible" />;
}
