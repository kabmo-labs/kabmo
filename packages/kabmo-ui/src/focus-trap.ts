/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Modal behaviour every kit overlay owes: focus moves into the surface, Tab
 * cannot walk behind it, the page under it does not scroll, and closing returns
 * focus where the reader left it.
 *
 * The host's own `Dialog` already does this; the kit's standalone surfaces
 * (a drawer, a sheet, a lightbox, a command palette) did not, so a keyboard user
 * could tab into the panel behind the scrim. One hook means the rules cannot
 * drift between them.
 */

import { useEffect } from 'preact/hooks';

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[contenteditable="true"],[tabindex]:not([tabindex="-1"])';

export function useFocusTrap(open: boolean, container: { current: HTMLElement | null }): void {
  useEffect(() => {
    const doc = globalThis.document;
    if (!open || typeof document === 'undefined') return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    // The page under a modal must not scroll behind it.
    body.style.overflow = 'hidden';

    const node = container.current;
    const focusables = (): HTMLElement[] => Array.from(node?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = focusables()[0];
    (first ?? node)?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !node) return;
      const items = focusables();
      if (items.length === 0) {
        event.preventDefault();
        node.focus();
        return;
      }
      const firstItem = items[0]!;
      const lastItem = items[items.length - 1]!;
      const active = document.activeElement;
      const outside = active === null || !node.contains(active);
      if (event.shiftKey && (active === firstItem || active === node || outside)) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && (active === lastItem || outside)) {
        event.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      doc.removeEventListener('keydown', onKeyDown);
      body.style.overflow = previousOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, container]);
}
