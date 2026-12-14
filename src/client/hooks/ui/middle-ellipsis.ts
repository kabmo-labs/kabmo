/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Middle-ellipsis for a flex-truncated label.
 *
 * The span stays flex-sized, so its client width is the available space; the
 * fitted text follows resizes, font swaps, and font-weight changes without
 * restructuring the row.
 */

import { useLayoutEffect, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import { truncateMiddle, type MiddleEllipsisResult } from '@/shared/lib/ui/middle-ellipsis';

const contexts = new WeakMap<Document, CanvasRenderingContext2D | null>();

function measurementContext(doc: Document): CanvasRenderingContext2D | null {
  if (contexts.has(doc)) return contexts.get(doc) ?? null;
  const canvas = doc.createElement('canvas');
  const context = canvas.getContext('2d');
  contexts.set(doc, context);
  return context;
}

interface Fitted {
  source: string;
  text: string;
  truncated: boolean;
}

export function useMiddleEllipsis(
  ref: RefObject<HTMLElement | null>,
  text: string,
  fontKey?: unknown,
): MiddleEllipsisResult {
  const [fitted, setFitted] = useState<Fitted | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const width = element.clientWidth;
      if (width <= 0) return;

      const doc = element.ownerDocument;
      const context = measurementContext(doc);
      if (!context) return;

      const style = doc.defaultView?.getComputedStyle(element);
      const font = style?.font || [
        style?.fontStyle,
        style?.fontWeight,
        style?.fontSize,
        style?.fontFamily,
      ].filter(Boolean).join(' ');
      if (font) context.font = font;

      const next = truncateMiddle(text, width, (value) => context.measureText(value).width);
      setFitted((prev) => (
        prev && prev.source === text && prev.text === next.text && prev.truncated === next.truncated
          ? prev
          : { source: text, text: next.text, truncated: next.truncated }
      ));
    };

    measure();
    element.ownerDocument.fonts?.ready?.then(measure).catch(() => {});

    let observer: ResizeObserver | null = null;
    const view = element.ownerDocument.defaultView;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(element);
    } else {
      view?.addEventListener('resize', measure);
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      view?.removeEventListener('resize', measure);
    };
  }, [ref, text, fontKey]);

  if (fitted?.source === text) return fitted;
  return { text, truncated: false };
}
