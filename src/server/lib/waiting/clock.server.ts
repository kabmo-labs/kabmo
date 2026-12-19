/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The waiting-prompt retry clock. Split from the sweep so the sweep stays a
 * pure, testable operation and the retry timer exists only while a prompt is
 * actually waiting.
 */

import { onRealtimeSignal } from '@kabmo-labs/kabmo-realtime-signals';
import { listWaitingPrompts } from '@/server/lib/waiting/store.server';
import { sweepWaitingPrompts } from '@/server/lib/waiting/runtime.server';
import { setWaitingSweepHandler } from '@/server/lib/waiting/sweep-trigger';

const TICK_MS = 5_000;
const FIRST_TICK_DELAY_MS = 3_000;

interface WaitingRuntimeSlot {
  timer: ReturnType<typeof setTimeout> | null;
  sweeping: boolean;
  pending: ReturnType<typeof setTimeout> | null;
  running: boolean;
  generation: number;
  unsubscribeSignal: (() => void) | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __kabmoWaitingRuntime: WaitingRuntimeSlot | undefined;
}

function slot(): WaitingRuntimeSlot {
  return (globalThis.__kabmoWaitingRuntime ??= {
    timer: null,
    sweeping: false,
    pending: null,
    running: false,
    generation: 0,
    unsubscribeSignal: null,
  });
}

/** Arm the next retry only when a prompt is genuinely still waiting. */
function reconcileWaitingRuntime(): void {
  const state = slot();
  if (!state.running) return;
  const generation = state.generation;
  void listWaitingPrompts().then((prompts) => {
    if (!state.running || state.generation !== generation) return;
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    if (!prompts.some((prompt) => prompt.status === 'waiting')) return;
    state.timer = setTimeout(() => {
      state.timer = null;
      sweepOnce();
    }, TICK_MS);
    state.timer.unref();
  }).catch((error) => console.error('[waiting] retry check failed:', error));
}

/** Run one sweep, coalescing a burst of triggers into one pass. */
function sweepOnce(): void {
  const state = slot();
  if (state.sweeping) return;
  state.sweeping = true;
  sweepWaitingPrompts()
    .catch((error) => console.error('[waiting] sweep failed:', error))
    .finally(() => {
      state.sweeping = false;
      reconcileWaitingRuntime();
    });
}

/** Ask for a sweep shortly. Called when a run ends and when a queue drains. */
export function scheduleWaitingSweep(delayMs = 1_600): void {
  const state = slot();
  if (state.pending) clearTimeout(state.pending);
  state.pending = setTimeout(() => {
    state.pending = null;
    sweepOnce();
  }, delayMs);
  state.pending.unref();
}

/** Start the retry clock. Idempotent: a second call is a no-op while one is running. */
export function startWaitingRuntime(): void {
  const state = slot();
  if (state.running) return;
  state.running = true;
  state.generation += 1;
  setWaitingSweepHandler((delayMs) => scheduleWaitingSweep(delayMs));
  state.unsubscribeSignal = onRealtimeSignal(({ signal }) => {
    if (signal !== 'waiting-changed' || state.sweeping) return;
    reconcileWaitingRuntime();
  });
  state.timer = setTimeout(() => {
    state.timer = null;
    sweepOnce();
  }, FIRST_TICK_DELAY_MS);
  state.timer.unref();
}

/** Stop the clock (shutdown, tests). */
export function stopWaitingRuntime(): void {
  const state = slot();
  state.running = false;
  state.generation += 1;
  state.unsubscribeSignal?.();
  state.unsubscribeSignal = null;
  setWaitingSweepHandler(null);
  if (state.pending) {
    clearTimeout(state.pending);
    state.pending = null;
  }
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
}
