/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The vertical drag behind the Files panel's outline.
 *
 * The gesture follows the chat column's edge drag, not `useSeparatorDrag`: this
 * pane does not pair with a neighbour in a panel group, and the divider is
 * drawn above the outline rather than between two sized panels. The properties
 * that matter are the same:
 *
 * - **A `pointermove` paints; only the release stores.** The stored value is a
 *   per-session slot (`files.outlineHeight`) whose write is debounced, but a
 *   drag also re-renders up to 500 outline rows per frame. The live height is
 *   local state, the release is the one commit, and a cancelled gesture drops
 *   the preview instead of pinning a height nobody chose.
 * - **The ceiling comes from the panel, measured at the press.** A stored
 *   height that was legal in a tall window must not squeeze the tree to zero in
 *   a short one; the drag clamps against the space the panel actually has.
 * - **The whole section grows, not the scroller alone.** A taller body without
 *   a taller section would clip inside the reveal wrapper.
 *
 * Pointer events are bound to `window` for move/up so the gesture survives the
 * pointer leaving the 10px strip — the same reason the column drag does.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { useSessionState } from '@/client/hooks/workspace/session-state';
import {
  OUTLINE_DEFAULT_HEIGHT,
  OUTLINE_KEYBOARD_STEP,
  clampOutlineHeight,
  outlineHeightCeiling,
} from '@/shared/lib/code/outline/resize';

export interface OutlineResize {
  /** The live body height: the draft during a drag, the stored value otherwise. */
  height: number;
  /** The tallest height the surrounding panel can hold right now. */
  max: number;
  /** A drag is in flight; the grip paints its active state. */
  resizing: boolean;
  onPointerDown: (event: TargetedPointerEvent<HTMLElement>) => void;
  onKeyDown: (event: TargetedKeyboardEvent<HTMLElement>) => void;
}

export function useOutlineResize(sectionRef: RefObject<HTMLElement | null>): OutlineResize {
  const [stored, setStored] = useSessionState<number>('files.outlineHeight', OUTLINE_DEFAULT_HEIGHT);
  // Local, not the session slot: a frame of drag must not queue a blob write
  // for a height the pointer has already left.
  const [draft, setDraft] = useState<number | null>(null);
  const draftRef = useRef<number | null>(null);
  const [max, setMax] = useState(outlineHeightCeiling(0));
  const [resizing, setResizing] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  // A stored height is repaired against the panel at mount and on every panel
  // resize, so a session last opened in a tall window cannot overflow a short
  // one. The observer watches the PARENT: the outline growing does not change
  // the panel's box, so this does not feed back into itself.
  useEffect(() => {
    const host = sectionRef.current?.parentElement;
    if (!host) return;
    const measure = () => setMax(outlineHeightCeiling(host.clientHeight));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, [sectionRef]);

  // The drag owns window listeners; an unmount mid-gesture must remove them
  // and put the body cursor back.
  useEffect(() => () => cleanupRef.current?.(), []);

  const height = clampOutlineHeight(draft ?? stored, max);

  const onPointerDown = (event: TargetedPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const ceiling = outlineHeightCeiling(sectionRef.current?.parentElement?.clientHeight ?? 0);
    setMax(ceiling);
    const startY = event.clientY;
    const startHeight = height;

    event.preventDefault();
    setResizing(true);
    const bodyCursor = document.body.style.cursor;
    const bodySelect = document.body.style.userSelect;
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';

    // One pending height and one frame flag: the last pointer position of a
    // frame is the one drawn.
    let pending = startHeight;
    let frame = 0;
    const onMove = (moveEvent: PointerEvent) => {
      // Dragging UP grows the outline: the divider sits above the body.
      pending = clampOutlineHeight(startHeight - (moveEvent.clientY - startY), ceiling);
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        draftRef.current = pending;
        setDraft(pending);
      });
    };

    const finish = (commit: boolean) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (frame !== 0) cancelAnimationFrame(frame);
      frame = 0;
      cleanupRef.current = null;
      document.body.style.cursor = bodyCursor;
      document.body.style.userSelect = bodySelect;
      setResizing(false);
      // A gesture that moved nothing — a click on the grip — stores nothing.
      if (commit && pending !== startHeight) setStored(pending);
      draftRef.current = null;
      setDraft(null);
    };
    const onUp = () => finish(true);
    const onCancel = () => finish(false);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    cleanupRef.current = () => finish(false);
  };

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLElement>) => {
    const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
    if (direction === 0) return;
    event.preventDefault();
    const ceiling = outlineHeightCeiling(sectionRef.current?.parentElement?.clientHeight ?? 0);
    setMax(ceiling);
    setStored(clampOutlineHeight(height + direction * OUTLINE_KEYBOARD_STEP, ceiling));
  };

  return { height, max, resizing, onPointerDown, onKeyDown };
}
