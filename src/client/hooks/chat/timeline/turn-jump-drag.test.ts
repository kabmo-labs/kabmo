/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import {
  parseTurnJumpPosition,
  TURN_JUMP_BUTTON_PX,
  turnJumpPositionStyle,
} from '@/client/hooks/chat/timeline/turn-jump-drag';

describe('the phone jump control position', () => {
  test('keeps only a finite position inside the pane', () => {
    expect(parseTurnJumpPosition(undefined)).toBeNull();
    expect(parseTurnJumpPosition('0.5,0.5')).toBeNull();
    expect(parseTurnJumpPosition({ x: Number.NaN, y: 0.5 })).toBeNull();
    expect(parseTurnJumpPosition({ x: 0.25, y: 0.75 })).toEqual({ x: 0.25, y: 0.75 });
    // A stored value from a larger pane is clamped rather than dropped: the
    // control must still be reachable on a phone that is narrower than the one
    // it was placed on.
    expect(parseTurnJumpPosition({ x: -2, y: 3 })).toEqual({ x: 0, y: 1 });
  });

  test('places the control by its travel, not by the pane size alone', () => {
    // The pane minus the 36px box is the travel; half of it leaves the control
    // at `50% - 18px`, so its RIGHT edge is inside the pane too.
    expect(turnJumpPositionStyle({ x: 0.5, y: 0.25 })).toEqual({
      left: `calc(50% - ${TURN_JUMP_BUTTON_PX / 2}px)`,
      top: `calc(25% - ${TURN_JUMP_BUTTON_PX / 4}px)`,
      right: 'auto',
    });
    expect(turnJumpPositionStyle(null)).toBeUndefined();
  });
});
