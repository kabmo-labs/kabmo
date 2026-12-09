/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Keeping the selected tab of a horizontal strip fully in view.
 *
 * The editor strip folds tabs by a count estimate, but chips are 120–210px
 * wide, so the estimate can still overflow: the RIGHTMOST tab — the one just
 * opened — is then clipped at the edge where the corner controls begin, which
 * reads as a tab hidden under them. The reveal is the minimum scroll that shows
 * it, so the earlier chips shift left and the new tab lands whole.
 *
 * The signature guard is what lets this run on every re-render and on every
 * resize without fighting a reader who scrolled the strip themselves.
 */

import { useCallback, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { scrollLeftForReveal } from '@/shared/lib/ui/scroll-reveal';
import type { OpenedFile } from '@kabmo-labs/kabmo-app-contracts/fs';

/** Breathing room left between a revealed tab and the strip's edge. */
const REVEAL_PAD_PX = 8;

export function useTabReveal(activeFileId: number | string | null, openedFiles: readonly OpenedFile[]) {
  const stripRef = useRef<HTMLDivElement>(null);
  // What the reveal should show, read from a resize without re-arming it.
  const latest = useRef({ activeFileId, openedFiles });
  latest.current = { activeFileId, openedFiles };
  /** The selection and strip width already revealed, so a reader's scroll stays put. */
  const revealedRef = useRef({ signature: '', width: 0 });

  const reveal = useCallback(() => {
    const strip = stripRef.current;
    // A column that is not on screen measures 0 wide; the observer re-runs this
    // once it appears.
    if (!strip || strip.clientWidth <= 0) return;
    const { activeFileId: active, openedFiles: files } = latest.current;
    if (active === null) return;
    const tab = [...strip.children].find(
      (child): child is HTMLElement => (child as HTMLElement).dataset.editorTab === String(active),
    );
    if (!tab) return;
    const signature = `${String(active)}\u0000${files.map((file) => String(file.id)).join('\u0000')}`;
    const seen = revealedRef.current;
    if (seen.signature === signature && seen.width === strip.clientWidth) return;
    revealedRef.current = { signature, width: strip.clientWidth };

    const stripRect = strip.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const next = scrollLeftForReveal(
      {
        scrollLeft: strip.scrollLeft,
        clientWidth: strip.clientWidth,
        scrollWidth: strip.scrollWidth,
        // Measured against the strip's own content start, which is where
        // `scrollLeft` counts from.
        start: tabRect.left - stripRect.left + strip.scrollLeft,
        size: tabRect.width,
      },
      REVEAL_PAD_PX,
    );
    if (next !== strip.scrollLeft) strip.scrollLeft = next;
  }, []);

  // A new selection, or a list that changed under it: opening a file appends a
  // chip past the right edge, and that chip is the active one.
  useLayoutEffect(reveal, [activeFileId, openedFiles.length, reveal]);

  // A width change is not a selection change: a strip that starts overflowing
  // only after the column narrows has no other signal.
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [reveal]);

  return stripRef;
}
