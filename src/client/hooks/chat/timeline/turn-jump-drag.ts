/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's "jump to your message" control: its stored GLOBAL position and
 * the long-press drag that writes it.
 *
 * The button used to be pinned to `top-3 right-3` of the chat pane. With the
 * floating chrome that is 12px from the window edge while the right drawer's
 * close control is one card gutter + hairline + its own inset inside it, so the
 * two round controls did not share an axis. The default position is stated in
 * the component through `--mobile-panel-edge`; this module owns everything that
 * happens once the user moves it.
 *
 * Why a long press: the button is also a TAP target that opens the turn list.
 * A drag that started on the first move would make every slightly-moved tap a
 * move instead of a tap. Holding first is the same "press, then move" the
 * phone's context menus use.
 *
 * The position is stored in `app_settings` — GLOBAL, not per session: the
 * control belongs to the chat surface, and a place chosen in one chat must not
 * jump back when the user switches sessions. It is stored as a FRACTION of the
 * travel the control has (pane width minus its own box), so a rotated phone or
 * a keyboard resize keeps it inside the pane instead of off screen.
 *
 * `pointermove` only previews; the release is the single settings POST. A
 * cancelled gesture keeps the last painted position rather than reverting
 * mid-animation, which would look like the control snapped back on its own.
 */

import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { TargetedPointerEvent } from 'preact';
import type { CSSProperties } from 'preact/compat';
import { readKabmoSetting, writeSetting } from '@/shared/lib/settings/client';

/** `app_settings` key holding the position, in the global (non-session) map. */
export const MOBILE_TURN_JUMP_POSITION_KEY = 'omp_mobile_turn_jump_position';

/** The control's box (`w-9 h-9`); the travel math and the CSS share this. */
export const TURN_JUMP_BUTTON_PX = 36;

/** How long the finger must rest before the drag starts. */
const LONG_PRESS_MS = 350;
/** Movement before the timer that turns the gesture into a scroll, not a drag. */
const SLOP_PX = 8;
/** How long a fired drag keeps suppressing the click it also produces. */
const CLICK_SUPPRESS_MS = 700;

export interface TurnJumpPosition {
  /** 0–1 of the pane's horizontal travel, 0 at the left edge. */
  x: number;
  /** 0–1 of the pane's vertical travel, 0 at the top edge. */
  y: number;
}

function unit(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.min(1, Math.max(0, value));
}

/** Read a stored position, dropping anything this build cannot place. */
export function parseTurnJumpPosition(value: unknown): TurnJumpPosition | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const x = unit(record.x);
  const y = unit(record.y);
  return x === null || y === null ? null : { x, y };
}

export function readTurnJumpPosition(): TurnJumpPosition | null {
  return parseTurnJumpPosition(readKabmoSetting<unknown>(MOBILE_TURN_JUMP_POSITION_KEY));
}

export function storeTurnJumpPosition(position: TurnJumpPosition): void {
  writeSetting(MOBILE_TURN_JUMP_POSITION_KEY, position);
}

/**
 * Place the 36px control at a fraction of its travel, in plain CSS: the
 * containing block's box minus the control's own size is `100% - 36px`, and
 * the same fraction of that travel is `x * 100% - x * 36px`.
 */
export function turnJumpPositionStyle(position: TurnJumpPosition | null): CSSProperties | undefined {
  if (!position) return undefined;
  const axis = (fraction: number) => `calc(${fraction * 100}% - ${fraction * TURN_JUMP_BUTTON_PX}px)`;
  return { left: axis(position.x), top: axis(position.y), right: 'auto' };
}

interface PressState {
  pointerId: number;
  button: HTMLElement;
  startX: number;
  startY: number;
  left: number;
  top: number;
  maxX: number;
  maxY: number;
  timer: ReturnType<typeof setTimeout> | null;
  active: boolean;
}

export interface TurnJumpDrag {
  /** The stored/painted position; null keeps the component's default corner. */
  position: TurnJumpPosition | null;
  /** A long press has armed the drag and the pointer owns the control. */
  dragging: boolean;
  /** Position declarations when the user has moved the control. */
  style: CSSProperties | undefined;
  onPointerDown: (event: TargetedPointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: TargetedPointerEvent<HTMLButtonElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  /** True once after a drag; the caller must not open the turn list then. */
  consumeClick: () => boolean;
}

export function useTurnJumpDrag(anchorRef: RefObject<HTMLElement | null>): TurnJumpDrag {
  const [position, setPosition] = useState<TurnJumpPosition | null>(readTurnJumpPosition);
  const [dragging, setDragging] = useState(false);
  const positionRef = useRef<TurnJumpPosition | null>(position);
  const pressRef = useRef<PressState | null>(null);
  const firedAtRef = useRef(0);
  positionRef.current = position;

  const clearPress = useCallback(() => {
    const press = pressRef.current;
    clearTimeout(press?.timer ?? undefined);
    pressRef.current = null;
  }, []);
  const cancelPress = useCallback(() => {
    clearPress();
    setDragging(false);
  }, [clearPress]);

  // A long press that outlives the control must not fire a state write. The
  // cleanup clears the timer only; setting state during unmount is pointless.
  useEffect(() => clearPress, [clearPress]);

  const onPointerDown = useCallback(
    (event: TargetedPointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      // A new press must never inherit the previous drag's click suppression.
      firedAtRef.current = 0;
      cancelPress();
      const anchor = anchorRef.current;
      const container = anchor?.offsetParent as HTMLElement | null;
      if (!anchor || !container) return;
      const area = container.getBoundingClientRect();
      const box = anchor.getBoundingClientRect();
      const press: PressState = {
        pointerId: event.pointerId,
        button: event.currentTarget,
        startX: event.clientX,
        startY: event.clientY,
        left: box.left - area.left,
        top: box.top - area.top,
        maxX: Math.max(1, area.width - box.width),
        maxY: Math.max(1, area.height - box.height),
        timer: null,
        active: false,
      };
      press.timer = setTimeout(() => {
        if (pressRef.current !== press) return;
        press.active = true;
        firedAtRef.current = 0;
        const next = {
          x: Math.min(1, Math.max(0, press.left / press.maxX)),
          y: Math.min(1, Math.max(0, press.top / press.maxY)),
        };
        positionRef.current = next;
        setPosition(next);
        setDragging(true);
        // The finger may already have left the control when the timer fires.
        // Capture is best-effort: a released pointer throws and the press is
        // then finished by the platform's cancel.
        try {
          press.button.setPointerCapture(press.pointerId);
        } catch {
          /* the pointer is already gone */
        }
      }, LONG_PRESS_MS);
      pressRef.current = press;
    },
    [anchorRef, cancelPress],
  );

  const onPointerMove = useCallback((event: TargetedPointerEvent<HTMLButtonElement>) => {
    const press = pressRef.current;
    if (!press || event.pointerId !== press.pointerId) return;
    const dx = event.clientX - press.startX;
    const dy = event.clientY - press.startY;
    if (!press.active) {
      if (Math.abs(dx) > SLOP_PX || Math.abs(dy) > SLOP_PX) {
        clearTimeout(press.timer ?? undefined);
        pressRef.current = null;
      }
      return;
    }
    event.preventDefault();
    const left = Math.min(press.maxX, Math.max(0, press.left + dx));
    const top = Math.min(press.maxY, Math.max(0, press.top + dy));
    const next = { x: Math.min(1, Math.max(0, left / press.maxX)), y: Math.min(1, Math.max(0, top / press.maxY)) };
    positionRef.current = next;
    setPosition(next);
  }, []);

  const finishPress = useCallback(() => {
    const press = pressRef.current;
    if (!press) return;
    clearTimeout(press.timer ?? undefined);
    pressRef.current = null;
    if (!press.active) return;
    setDragging(false);
    firedAtRef.current = Date.now();
    const next = positionRef.current;
    if (next) storeTurnJumpPosition(next);
    try {
      press.button.releasePointerCapture(press.pointerId);
    } catch {
      /* already released */
    }
  }, []);

  const consumeClick = useCallback(() => {
    if (firedAtRef.current === 0) return false;
    const recent = Date.now() - firedAtRef.current < CLICK_SUPPRESS_MS;
    firedAtRef.current = 0;
    return recent;
  }, []);

  return {
    position,
    dragging,
    style: turnJumpPositionStyle(position),
    onPointerDown,
    onPointerMove,
    onPointerUp: finishPress,
    onPointerCancel: finishPress,
    consumeClick,
  };
}
