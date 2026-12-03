/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The picker's chrome-band geometry, in one place.
 *
 * Four bands stand on top of the model list — Add provider, Search, the thinking
 * ladder and the harness strip — and each used to own its padding, so they
 * measured 35, 34, 32 and 40px. The strip read as a different window from the
 * rows under it. Stating the height once is what makes them one rhythm.
 */

/**
 * The height of every picker band.
 *
 * 36px is the desktop density: an 18px mark with 9px above and below.
 *
 * `shrink-0` is load-bearing: the card is a flex COLUMN whose list sibling is
 * clamped by a max height, and a fixed-height band that is allowed to shrink did
 * exactly that — measured, the thinking ladder collapsed from 36px to its 20.3px
 * content while the add and search rows kept their height.
 *
 * On a coarse pointer it grows to 48px because every harness tab is a
 * `tap-chip`: that floor is 44px, and the strip keeps 4px of air around it.
 * A fixed band height on a touch device must hold the tab, not clip it.
 */
export const PICKER_BAND_HEIGHT = 'h-9 shrink-0 pointer-coarse:h-12';

/**
 * The harness strip's leading inset, so its FIRST mark sits on the same column
 * as the Add provider plus, the search glyph and the thinking brain.
 *
 * A fine-pointer tab is a 24px box (a 12px mark plus `p-1.5`), so its mark
 * centres 12px into the tab. The band rail's marks centre at `pl-2.5` (10px)
 * plus half of the 18px slot (9px) = 19px, and `7 + 12 = 19`.
 */
export const PICKER_STRIP_INSET = 'pl-[7px] pointer-coarse:pl-0';

/**
 * The coarse-pointer pull, applied to the strip itself.
 *
 * A coarse tab reaches its 44px `tap-chip` floor, so its centred mark sits 22px
 * in instead of 12px. Pulling the whole strip 3px left (background included)
 * makes `0 - 3 + 22 = 19` again; without it every tab's mark sat 10px right of
 * the column the rows below share. On the phone the strip still starts inside
 * the frame; in the desktop popover the card's own clip trims the 2px that
 * crosses its border.
 */
export const PICKER_STRIP_SHIFT = 'pointer-coarse:-ml-[3px]';
