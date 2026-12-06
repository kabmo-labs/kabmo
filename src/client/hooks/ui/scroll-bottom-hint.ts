/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * True while a scroller holds content BELOW its visible area.
 *
 * A scroller with no chrome does not say it continues: the About card's harness
 * list ends mid-row at the card's edge, and nothing there tells a reader that
 * four more agents sit under the fold. The caller draws a jump control from this
 * flag, so the affordance appears exactly when there is something to jump to and
 * disappears at the tail.
 *
 * Three signals, because the answer changes without a scroll:
 *
 * - `scroll` — the reader moved.
 * - the scroller's own resize — the card is bounded by the viewport, so a
 *   shorter window hides more of the same list.
 * - the CONTENT's resize — rows arrive after a probe, a job's log line lands,
 *   the loading skeleton is replaced by the real table. None of those fire a
 *   scroll event, and all of them change `scrollHeight`.
 *
 * A scroller that has not been laid out (0x0, e.g. inside a `display: none`
 * screen) reports "fits" for both values, which is the absence of a measurement
 * rather than an answer; it is skipped and the previous answer stands.
 */

import { useEffect, useState } from 'preact/hooks';
import type { RefObject } from 'preact';

/**
 * Slack for a fractional `scrollTop` left by a smooth scroll. Below this the
 * viewport counts as being at the tail.
 */
const AT_TAIL_PX = 4;

/**
 * @param ref The scrolling element.
 * @param active Re-arm when this flips (a caller that mounts the scroller in a
 *   later render than the hook, such as an exit-animated dialog).
 */
export function useScrollableBelow(
  ref: RefObject<HTMLElement | null>,
  active = true,
): boolean {
  const [below, setBelow] = useState(false);

  useEffect(() => {
    if (!active) return;
    const element = ref.current;
    if (!element) return;

    const measure = () => {
      // No layout to measure: keep the last real answer.
      if (element.clientHeight === 0) return;
      setBelow(element.scrollHeight - element.scrollTop - element.clientHeight > AT_TAIL_PX);
    };

    measure();
    element.addEventListener('scroll', measure, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(element);
      const content = element.firstElementChild;
      if (content) observer.observe(content);
    }

    return () => {
      element.removeEventListener('scroll', measure);
      observer?.disconnect();
    };
  }, [ref, active]);

  return below;
}
