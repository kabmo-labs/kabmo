/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The floating chrome card's geometry, in pixels.
 *
 * The stylesheet states the same gutter as `--float-gutter`; these constants
 * are what the panel arithmetic reserves around a view's body, so the CSS and
 * the width solver cannot disagree (`floating.test.ts` pins the pair).
 */

/** The gap between a floating card and the panel edge it sits in. */
export const FLOATING_GUTTER_PX = 5;

/**
 * Everything a card takes out of its panel's outer box: one gutter (the card is
 * `100% - gutter` wide, with half a gutter on each side) plus the card's own 1px
 * border on each side. A 44px rail inside a 51px panel is exactly this much
 * chrome plus the rail.
 */
export const FLOATING_CARD_INSET_PX = FLOATING_GUTTER_PX + 2;
