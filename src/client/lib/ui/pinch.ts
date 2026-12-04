/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Two-finger pinch arithmetic for the zoom surfaces.
 *
 * A pinch is two contacts and the change between two samples, not a library.
 * Keeping the numbers here is what lets the editor stage and the full-screen
 * viewer answer a pinch identically; wiring the midpoint math twice is how one
 * of them ends up zooming about a corner.
 */

export interface PinchFrame {
  /** Distance ratio between the two contacts since the previous frame. */
  scale: number;
  /** Midpoint of the contacts, in client coordinates — the zoom anchor. */
  x: number;
  y: number;
  /** Midpoint movement since the previous frame, in client px. */
  dx: number;
  dy: number;
}

export interface PinchContact {
  id: number;
  x: number;
  y: number;
}

interface Sample {
  distance: number;
  x: number;
  y: number;
}

export class PinchTracker {
  private contacts = new Map<number, { x: number; y: number }>();
  private previous: Sample | null = null;

  /** Two contacts are down: a pinch, not a drag. */
  get pinching(): boolean {
    return this.contacts.size >= 2;
  }

  /** Record a contact. The first two contacts are the ones a pinch measures. */
  begin(id: number, x: number, y: number): void {
    this.contacts.set(id, { x, y });
    this.previous = this.sample();
  }

  /** Move a contact; a frame exists only while two contacts are down. */
  move(id: number, x: number, y: number): PinchFrame | null {
    const contact = this.contacts.get(id);
    if (!contact) return null;
    contact.x = x;
    contact.y = y;
    if (this.contacts.size < 2) return null;
    const now = this.sample();
    if (!now) return null;
    const previous = this.previous;
    this.previous = now;
    // A midpoint that has not moved yet (a contact landing, not moving) has no
    // distance to compare, so it contributes pan only.
    return {
      scale: previous && previous.distance > 0 ? now.distance / previous.distance : 1,
      x: now.x,
      y: now.y,
      dx: previous ? now.x - previous.x : 0,
      dy: previous ? now.y - previous.y : 0,
    };
  }

  /**
   * Drop a contact. Returns the contact still down, if any, so panning
   * continues from the finger the reader kept instead of waiting for a press.
   */
  end(id: number): PinchContact | null {
    // A mouse release arrives here too; only a tracked contact may hand panning
    // to another finger.
    if (!this.contacts.delete(id)) return null;
    this.previous = this.sample();
    const remaining = this.contacts.entries().next();
    if (remaining.done) return null;
    const [remainingId, point] = remaining.value;
    return { id: remainingId, x: point.x, y: point.y };
  }

  reset(): void {
    this.contacts.clear();
    this.previous = null;
  }

  private sample(): Sample | null {
    const [first, second] = [...this.contacts.values()];
    if (!first || !second) return null;
    return {
      distance: Math.hypot(second.x - first.x, second.y - first.y),
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
    };
  }
}
