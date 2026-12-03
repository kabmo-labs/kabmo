/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The shared geometry of the composer's action controls (Stop, Send and the
 * mic), because they are one visual cluster.
 *
 * They used to state their own boxes: `rounded` on send (4px, below DESIGN.md
 * §5's 6-8px control radius) and `rounded-md` on a phone's stop, so the pair
 * disagreed on radius and only agreed on size by coincidence. Both are 28px on
 * a desktop and 32px on a phone, from ONE pair of classes in the callers, so a
 * future size change cannot land on one control and miss the other.
 *
 * `focus-visible` is not decoration: the send and stop controls had no focus
 * treatment at all, so the two controls that start and end a turn were the only
 * interactive elements in the composer a keyboard user could not see. The ring
 * is ink at 50%, not the `/20`-`/30` the timeline cards use: WCAG 1.4.11 wants
 * 3:1 for a focus indicator, and on `paper` the ramp measures `/30` 1.97, `/45`
 * 2.96 and `/50` 3.43. It is offset by 2px of the card's own paper so the ring
 * never touches the glyph it surrounds.
 *
 * The transition is Tailwind's own `transition` (colour, background, border,
 * box-shadow, transform), not a hand-listed property set: those are the five
 * things these buttons can change, and they are the default for a reason.
 */
export const ACTION_BASE =
  'tap-target flex items-center justify-center rounded-lg flex-shrink-0 cursor-pointer ' +
  'transition duration-150 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/50 ' +
  'focus-visible:ring-offset-2 focus-visible:ring-offset-paper';

/**
 * The box every control in that cluster occupies: 32px on a phone (the touch
 * floor's real geometry) and 28px on the desktop toolbar. Callers take the
 * pair from here rather than restating a ternary, so the stretch control in
 * the row above cannot drift off the Send/mic column it sits over.
 */
export function actionBox(isMobile: boolean): string {
  return isMobile ? 'w-8 h-8' : 'w-7 h-7';
}
