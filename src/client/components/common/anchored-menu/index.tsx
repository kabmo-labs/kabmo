/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A menu that hangs off a trigger, portalled to `document.body`.
 *
 * Two defects make this its own module rather than a class on each call site:
 *
 * - **A dropdown inside a `z-index`ed ancestor cannot paint over its siblings.**
 *   A positioned or flex item with a `z-index` establishes a stacking context,
 *   so a `z-50` menu inside the sidebar's `sticky z-10` workspace header was
 *   still BELOW the next workspace's `sticky z-10` header — the reported "menu
 *   appears, then disappears under the folder below it". Measured before this
 *   module: `elementFromPoint` at the menu's own centre answered the next
 *   header's button. The desktop navbar had the same shape one level up: the
 *   `header` is a flex item at `z-20`, so the server panel's `z-50` lost to
 *   anything at `z-20`+ in the chat column.
 * - **`overflow` clips a menu, `fixed` or not.** A menu drawn inside the
 *   sidebar's scroller is cut at the scroller's edge and drifts with the rows
 *   when it scrolls (`toolbar-row/OverflowMenu` documents the same bug from the
 *   other direction).
 *
 * So the panel is a `fixed` node in `document.body` at `z-[70]` — above the
 * navbar (`z-20`), the panels (`z-50`) and the modals (`z-[60]`), below toasts
 * (`z-[200]`) — placed from the trigger's measured rectangle (`placeMenu`) and
 * measured again whenever its own content changes height.
 *
 * The dismissal surface is a full-viewport layer at the same layer, which is
 * also what makes the grid behind it inert: a click outside closes the menu,
 * and the wheel cannot scroll the list out from under it.
 *
 * The phone's menus use it too, with the same anchor: a popover belongs under
 * the control that opened it, at every width. Pinning it to the title bar's
 * inset instead put the context-usage panel over the header and at the far side
 * of the screen from the ring that was pressed.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { CSSProperties } from 'preact/compat';
import { createPortal } from 'preact/compat';
import { placeMenu, type AnchorRect, type MenuAlign, type MenuPlacement } from '@/shared/lib/ui/menu-anchor';
import { usePresence } from '@/client/hooks/ui/presence';
import { OVERLAY_EXIT_MS } from '@/shared/lib/ui/motion';

export interface AnchoredMenuProps {
  /** The trigger's viewport rectangle, or null while the menu is closed. */
  anchor: AnchorRect | null;
  align?: MenuAlign;
  /**
   * `dialog` for the server sheet — a panel with headings and an Add form.
   * `listbox` for a chip that opens its option list (the access, thinking and
   * session-mode controls). `menu` for a panel whose rows already claim
   * `menuitem`/`menuitemradio` (the workspace and worktree menus). Omitted for
   * the folder menus: their rows are plain buttons (as they were before the
   * portal), and claiming `menu` would promise arrow-key roving that no one
   * implements.
   */
  role?: 'dialog' | 'listbox' | 'menu';
  /** The panel's DOM id, so a trigger's `aria-controls` keeps pointing at it. */
  id?: string;
  /** Names the panel; every caller labels it by the trigger it opened from. */
  ariaLabel?: string;
  /** The panel's own chrome: width, padding, border, typography. */
  className: string;
  /** Close on Escape, on a click outside, and on a context menu. */
  onClose: () => void;
  children: ComponentChildren;
}

export function AnchoredMenu({
  anchor,
  align = 'end',
  role,
  id,
  ariaLabel,
  className,
  onClose,
  children,
}: AnchoredMenuProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);

  // Measured before paint, and re-measured on every render: the folder menu
  // swaps its rows for the delete confirmation, which changes its height, and a
  // placement computed for the shorter menu put the longer one past the window
  // edge. The state is only written when a number actually moved, so this
  // settles in one extra render instead of looping.
  //
  // The viewport is read from the panel's OWN document, never the global: this
  // component portals out of its host tree, so `panelRef.current.ownerDocument`
  // is the document it actually paints into. A global read is a second opinion
  // that can be absent — measured under `bun test` on Windows, where a deferred
  // flush landed after the suite restored the globals and the menu died with
  // `ReferenceError: document is not defined`.
  useLayoutEffect(() => {
    const el = panelRef.current;
    const view = el?.ownerDocument.defaultView;
    if (!anchor || !el || !view) return;
    const box = el.getBoundingClientRect();
    const next = placeMenu(
      anchor,
      { width: box.width, height: box.height },
      { width: view.innerWidth, height: view.innerHeight },
      align,
    );
    setPlacement((prev) =>
      prev && prev.top === next.top && prev.left === next.left && prev.maxHeight === next.maxHeight ? prev : next,
    );
  });

  const open = anchor !== null;
  // A menu closes on the anchor going null, which used to remove the portal in
  // the same frame. The exit keeps the last placement for `OVERLAY_EXIT_MS`, so
  // the panel fades where the user last saw it instead of blinking out.
  const presence = usePresence(open, OVERLAY_EXIT_MS);

  useEffect(() => {
    if (!open) return;
    const doc = panelRef.current?.ownerDocument;
    if (!doc) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    doc.addEventListener('keydown', onKeyDown);
    return () => doc.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Nothing to portal into means nothing to draw. The global is read ONCE here
  // rather than inside an effect, so a menu whose render was deferred until
  // after the document went away reports the absence instead of throwing.
  const host = typeof document === 'undefined' ? null : document.body;
  if (!presence.mounted || !host) return null;

  const style: CSSProperties = placement
    ? { top: `${placement.top}px`, left: `${placement.left}px`, maxHeight: `${placement.maxHeight}px` }
    : // The single pre-measure render. Hidden rather than drawn at 0,0, so a
      // menu never flashes in the corner before the layout effect settles it.
      { top: '0px', left: '0px', visibility: 'hidden' };

  return createPortal(
    <div
      className={`fixed inset-0 z-[70] ${presence.leaving ? 'presence-leaving pointer-events-none' : 'presence-fade'}`}
      data-presence={presence.leaving ? 'leaving' : 'open'}
      onClick={onClose}
      onContextMenu={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div
        ref={panelRef}
        id={id}
        role={role}
        aria-label={ariaLabel}
        // `glass-popover` belongs to the PRIMITIVE, not to each caller: every
        // menu this renders is an anchored floating panel, and the tier is inert
        // in the classic look (all of its rules are `[data-surface="glass"]`), so
        // a caller that forgets it is the only way a dropdown stays opaque.
        className={`glass-popover fixed z-[70] overflow-y-auto overscroll-contain ${presence.leaving ? '' : 'presence-enter'} ${className}`}
        style={style}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    host,
  );
}
