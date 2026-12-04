/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { describe, expect, test } from 'bun:test';
import { PinchTracker } from '@/client/lib/ui/pinch';

describe('PinchTracker', () => {
  test('one contact is a pan, never a pinch', () => {
    const tracker = new PinchTracker();
    tracker.begin(1, 10, 10);
    expect(tracker.pinching).toBe(false);
    expect(tracker.move(1, 40, 50)).toBeNull();
  });

  test('contacts moving apart scale by the distance ratio', () => {
    const tracker = new PinchTracker();
    tracker.begin(1, 100, 100);
    tracker.begin(2, 200, 100);
    const frame = tracker.move(2, 300, 100);
    expect(frame).not.toBeNull();
    expect(frame?.scale).toBeCloseTo(2);
    // The midpoint is the anchor: it moved 50px right with the two fingers.
    expect(frame?.x).toBeCloseTo(200);
    expect(frame?.y).toBeCloseTo(100);
    expect(frame?.dx).toBeCloseTo(50);
    expect(frame?.dy).toBeCloseTo(0);
  });

  test('both contacts moving together pan without scaling', () => {
    const tracker = new PinchTracker();
    tracker.begin(1, 100, 100);
    tracker.begin(2, 200, 100);
    // A touchscreen reports one contact per event, so the pair is only back to
    // its original span on the second event; the product of the frames is the
    // gesture's actual zoom, and both midpoints contribute their pan.
    const first = tracker.move(1, 130, 140);
    const second = tracker.move(2, 230, 140);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect((first?.scale ?? 0) * (second?.scale ?? 0)).toBeCloseTo(1);
    expect((first?.dx ?? 0) + (second?.dx ?? 0)).toBeCloseTo(30);
    expect((first?.dy ?? 0) + (second?.dy ?? 0)).toBeCloseTo(40);
  });

  test('lifting one contact hands the remaining one back for panning', () => {
    const tracker = new PinchTracker();
    tracker.begin(1, 100, 100);
    tracker.begin(2, 200, 100);
    expect(tracker.pinching).toBe(true);
    expect(tracker.end(2)).toEqual({ id: 1, x: 100, y: 100 });
    expect(tracker.pinching).toBe(false);
    expect(tracker.move(1, 120, 100)).toBeNull();
  });

  test('releasing a pointer that never pressed is not a handoff', () => {
    const tracker = new PinchTracker();
    tracker.begin(1, 100, 100);
    tracker.begin(2, 200, 100);
    // A mouse release while two fingers are down must not restart the pan.
    expect(tracker.end(9)).toBeNull();
    expect(tracker.pinching).toBe(true);
  });

  test('reset forgets contacts still captured', () => {
    const tracker = new PinchTracker();
    tracker.begin(1, 0, 0);
    tracker.begin(2, 50, 0);
    tracker.reset();
    expect(tracker.pinching).toBe(false);
    expect(tracker.move(1, 90, 0)).toBeNull();
  });
});
