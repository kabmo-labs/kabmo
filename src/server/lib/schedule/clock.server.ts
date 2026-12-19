/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The scheduled-task clock. It arms one setTimeout for the earliest enabled
 * task's next fire; with no tasks it holds no timer at all.
 */

import { nextScheduledTaskAt } from '@/server/lib/schedule/store.server';
import { tickSchedules } from '@/server/lib/schedule/runtime.server';

/** Delay before the first check: boot work owns the first seconds. */
const FIRST_TICK_DELAY_MS = 5_000;

interface ScheduleClockSlot {
  timer: NodeJS.Timeout | null;
  ticking: boolean;
  running: boolean;
  generation: number;
  rearm: (() => void) | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __kabmoScheduleClock: ScheduleClockSlot | undefined;
}

function slot(): ScheduleClockSlot {
  return (globalThis.__kabmoScheduleClock ??= {
    timer: null,
    ticking: false,
    running: false,
    generation: 0,
    rearm: null,
  });
}

/** Start the clock. Idempotent: a second call is a no-op while one is running. */
export function startScheduleRuntime(): void {
  const state = slot();
  if (state.running) return;
  state.running = true;
  state.generation += 1;
  const generation = state.generation;
  let armToken = 0;

  const armNext = (minimumDelay: number): void => {
    const token = ++armToken;
    if (!state.running || state.generation !== generation) return;
    void nextScheduledTaskAt()
      .then((next) => {
        if (token !== armToken || !state.running || state.generation !== generation) return;
        if (next === null) return;
        if (state.timer) clearTimeout(state.timer);
        const delay = Math.max(minimumDelay, next - Date.now(), 0);
        state.timer = setTimeout(tick, delay);
        state.timer.unref();
      })
      .catch((error) => console.error('[schedule] next-run lookup failed:', error));
  };

  const tick = (): void => {
    state.timer = null;
    if (!state.running || state.generation !== generation || state.ticking) return;
    state.ticking = true;
    tickSchedules()
      .catch((error) => console.error('[schedule] tick failed:', error))
      .finally(() => {
        state.ticking = false;
        armNext(0);
      });
  };

  state.rearm = () => {
    if (!state.running || state.ticking) return;
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    armNext(0);
  };
  armNext(FIRST_TICK_DELAY_MS);
}

/** Re-read the next due time after a task mutation. */
export function wakeScheduleRuntime(): void {
  slot().rearm?.();
}

/** Stop the clock (shutdown, tests). */
export function stopScheduleRuntime(): void {
  const state = slot();
  state.running = false;
  state.generation += 1;
  state.rearm = null;
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
}
