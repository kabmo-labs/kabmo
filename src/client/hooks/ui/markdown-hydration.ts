/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The two post-mount hydration passes a rendered markdown document needs.
 *
 * Extracted from `MarkdownRenderer` for the per-file ceiling, and they belong in
 * a hook because they are not rendering: both observe the container and swap
 * placeholders for real content after the HTML string landed.
 *
 * ## Why an observer, in both cases
 *
 * The container's `innerHTML` can be replaced with an IDENTICAL string — the
 * chat timeline re-renders a message, a preview re-renders after a save — and
 * the effect does not re-run for an unchanged dependency. New placeholders would
 * then sit unhydrated forever. Each hydrator writes only inside the placeholder
 * elements it found, so it never re-triggers its own observer.
 *
 * ## KaTeX is lazy, mermaid is not
 *
 * `marked.ts` emits a `math-pending` span and `katex.ts` swaps it once ~522 kB
 * of JS arrives; a message with no math must never pay for that fetch. Mermaid
 * bakes the palette into its SVG, so every theme write has to re-render it — the
 * trigger is the `data-theme` ATTRIBUTE rather than the `omp:theme-changed`
 * event, because the navbar toggle and the settings modal are both writers and
 * observing the attribute catches all of them.
 */

import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect } from 'preact/hooks';

import { hydrateMathBlocks } from '@/shared/lib/markdown/katex';
import { hydrateMermaidBlocks } from '@/shared/lib/markdown/mermaid';
import { LOCAL_IMAGE_ATTR, sessionImageUrl } from '@/shared/lib/chat/timeline/local-image';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Replace `math-pending` placeholders for real KaTeX markup, when there are any. */
export function useMathHydration(container: RefObject<HTMLElement | null>, html: string, active: boolean): void {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const element = container.current;
    if (!element) return;

    let cancelled = false;
    const hydrate = async () => {
      if (!element.isConnected) return;
      await hydrateMathBlocks(element);
      if (cancelled) return;
    };
    void hydrate();
    const observer = new MutationObserver(() => {
      if (element.isConnected) void hydrateMathBlocks(element);
    });
    observer.observe(element, { childList: true });

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [container, active, html]);
}

/** How long the content must stay still before a first diagram render starts. */
export const MERMAID_SETTLE_MS = 120;

/** One automatic retry for a block whose first render failed. */
const MERMAID_RETRY_MS = 400;

type MermaidHydrator = typeof hydrateMermaidBlocks;

export interface MermaidHydrationOptions {
  container: RefObject<HTMLElement | null>;
  html: string;
  active: boolean;
  /** The block the open diagram viewer was read from, so a theme write can re-read it. */
  diagramBlock: RefObject<HTMLElement | null>;
  /**
   * The block the viewer is showing, re-rendered for the new palette.
   *
   * The caller reads it (`readDiagramBlock`) because the snapshot type belongs
   * to the viewer, not to hydration — this module never needs to know what a
   * diagram IS.
   */
  onDiagramBlock: (block: HTMLElement) => void;
  /** The hydrator; a test substitutes its own so timing is observable. */
  hydrate?: MermaidHydrator;
}

/**
 * Draw every `mermaid-block` placeholder, and re-draw on a palette change.
 *
 * A full render WAITS for the content to settle. Streaming replaces the whole
 * container's `innerHTML` on every chunk, so a render started per frame targets
 * a node the next chunk throws away; worse, the FIRST render of a node is its
 * only chance to start, and a transient mermaid failure there left the block on
 * `error` with no later content change to retry it — the reported "the diagram
 * only appears after a reload". Cached SVGs still restore synchronously, and a
 * block that comes out of the settled render in `error` gets one delayed retry.
 */
export function useMermaidHydration({
  container,
  html,
  active,
  diagramBlock,
  onDiagramBlock,
  hydrate = hydrateMermaidBlocks,
}: MermaidHydrationOptions): void {
  useIsomorphicLayoutEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const element = container.current;
    if (!element) return;

    let settleTimer: number | undefined;
    let retryTimer: number | undefined;
    let disposed = false;

    const run = async () => {
      if (disposed || !element.isConnected) return;
      await hydrate(element);
    };

    /**
     * Render once the markup has been quiet for a beat. Every content change
     * re-runs this effect, whose cleanup clears the timer — so a streaming row
     * gets exactly one render, after its last chunk.
     */
    const scheduleSettled = () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        void (async () => {
          await run();
          if (disposed || !element.isConnected) return;
          if (!element.querySelector('.mermaid-block[data-mermaid-state="error"]')) return;
          // Exactly one retry: a diagram that still fails is deterministic, and
          // the block's own Refresh button is the manual path back.
          window.clearTimeout(retryTimer);
          retryTimer = window.setTimeout(() => void run(), MERMAID_RETRY_MS);
        })();
      }, MERMAID_SETTLE_MS);
    };

    // Cached SVGs are synchronous and cheap; they are what keeps a remounted
    // block from flashing the placeholder during scrolling.
    void hydrate(element, { cachedOnly: true });
    scheduleSettled();

    const observer = new MutationObserver(() => {
      if (disposed || !element.isConnected) return;
      void hydrate(element, { cachedOnly: true });
      scheduleSettled();
    });
    observer.observe(element, { childList: true });

    const rehydrateForTheme = async () => {
      await run();
      const block = diagramBlock.current;
      // A timeline re-render can replace the block under an open viewer; keep
      // the last snapshot then rather than closing the viewer on the user.
      if (!block?.isConnected) return;
      onDiagramBlock(block);
    };
    const themeObserver = new MutationObserver(() => void rehydrateForTheme());
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    return () => {
      disposed = true;
      window.clearTimeout(settleTimer);
      window.clearTimeout(retryTimer);
      observer.disconnect();
      themeObserver.disconnect();
    };
  }, [container, html, active, diagramBlock, onDiagramBlock, hydrate]);
}

/**
 * Point every marked local image at the session's image route.
 *
 * `markLocalImageSources` moved the path off `src` before sanitization, so the
 * browser has not requested `/Users/…` (or been refused a `file:///…`); this is
 * the one place that turns the reference back into a URL. It re-runs on every
 * render because the timeline replaces the container's HTML on a streaming
 * frame, and it is idempotent — the attribute is read from the markup, not
 * remembered.
 */
export function useLocalImageSources(
  container: RefObject<HTMLElement | null>,
  html: string,
  sessionId: string | undefined,
): void {
  useIsomorphicLayoutEffect(() => {
    if (!sessionId || typeof window === 'undefined') return;
    const element = container.current;
    if (!element) return;
    for (const image of element.querySelectorAll<HTMLImageElement>(`img[${LOCAL_IMAGE_ATTR}]`)) {
      const reference = image.getAttribute(LOCAL_IMAGE_ATTR);
      if (!reference) continue;
      const src = sessionImageUrl(sessionId, reference);
      if (image.getAttribute('src') !== src) image.setAttribute('src', src);
      image.setAttribute('loading', 'lazy');
      image.setAttribute('decoding', 'async');
    }
  }, [container, html, sessionId]);
}
