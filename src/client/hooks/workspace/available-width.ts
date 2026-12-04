import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';

/**
 * Measure an element's content width and keep it current.
 *
 * Panel widths are stored as a share of the group's available area, so the
 * group has to report that area before any fraction can become pixels. Returns
 * `null` until the first measurement — callers must treat that as "unknown",
 * not as zero, or a panel would collapse on its first render.
 *
 * `ResizeObserver` is not optional here: the width changes on a window resize,
 * on a devtools dock, and on a sibling panel being toggled, and none of those
 * are `window` events.
 */
export function useAvailableWidth(ref: RefObject<HTMLElement | null>): number | null {
  const [available, setAvailable] = useState<number | null>(null);
  // The last width this hook published, so the layout-effect re-read below can
  // tell a real change from a render that changed nothing.
  const measuredRef = useRef<number | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      measuredRef.current = element.clientWidth || null;
      setAvailable(element.clientWidth || null);
    });
    observer.observe(element);
    measuredRef.current = element.clientWidth || null;
    setAvailable(element.clientWidth || null);

    return () => observer.disconnect();
  }, [ref]);

  // A collapsed sibling changes this element's width in the same COMMIT the
  // mode changed, while the observer only reports on the NEXT frame. Every
  // panel width is derived from this number, so that one-frame lag made the
  // filler stretch first and give the pixels back once the fixed panels caught
  // up (measured 85px on the full-view gate). Reading in a layout effect
  // publishes the new width before paint, in the same commit.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const width = element.clientWidth || null;
    if (width === measuredRef.current) return;
    measuredRef.current = width;
    // OUT of the commit phase on purpose: a synchronous re-render here can land
    // while a lazy view is suspended, and Preact rejects the thrown promise
    // when the update comes from an effect. A microtask still runs before the
    // frame paints.
    queueMicrotask(() => setAvailable(width));
  });

  return available;
}
