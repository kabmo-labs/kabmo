/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The clock behind `api.background.schedule()`.
 *
 * `createPluginBackground` only RECORDS a schedule; this module is the one
 * consumer of `LoadedPlugin.background.schedules`. Without it a declared
 * schedule was inert — measured: the bundled `session-info` (`5m`) and `stats`
 * (`1h`) schedules never fired, so a plugin author's only working background
 * option was `service()`, which starts at declaration and therefore cannot be
 * periodic without owning a timer the host cannot see.
 *
 * Serial on purpose, the same rule the scheduled-task runtime follows: a tick
 * runs one due schedule at a time, so a burst cannot start ten jobs against the
 * same CPU. A run that throws is reported under the plugin's own name and the
 * schedule still advances — a permanently failing schedule must not spin.
 *
 * The state is anchored on `globalThis` because `bun --hot` re-evaluates this
 * module while the interval it started is still live; a module-level handle
 * would come back null and the next start would leave a second ticker running.
 */

import { getDb } from '@/server/db.server';
import { advancePluginSchedule, type PluginSchedule } from '@/server/lib/plugins/background.server';
import { loadedPlugins } from '@/server/lib/plugins/loader.server';
import {
  claimPluginSchedule,
  insertPluginSchedule,
  readPluginScheduleNext,
  setPluginScheduleNext,
} from '@/server/lib/plugins/schedule-store.server';

/** The first look, after the boot's plugin pass has registered its schedules. */
export const PLUGIN_SCHEDULE_FIRST_TICK_MS = 5_000;

interface RunnerState {
  timer: NodeJS.Timeout | null;
  ticking: boolean;
  running: boolean;
  generation: number;
  rearm: (() => void) | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __kabmoPluginScheduleRunner: RunnerState | undefined;
}

function state(): RunnerState {
  return (globalThis.__kabmoPluginScheduleRunner ??= {
    timer: null,
    ticking: false,
    running: false,
    generation: 0,
    rearm: null,
  });
}

function nextPluginScheduleAt(): number | null {
  let next: number | null = null;
  for (const record of loadedPlugins()) {
    for (const schedule of record.background.schedules) {
      if (!Number.isFinite(schedule.nextRunAt)) continue;
      if (next === null || schedule.nextRunAt < next) next = schedule.nextRunAt;
    }
  }
  return next;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * One pass: run every schedule whose fire time has arrived, then advance it.
 *
 * Exported for tests and for a manual tick; the interval below is the only
 * production caller. Returns how many schedules ran.
 */
export async function tickPluginSchedules(now = Date.now()): Promise<number> {
  let ran = 0;
  for (const record of loadedPlugins()) {
    for (const schedule of record.background.schedules) {
      if (schedule.nextRunAt > now) continue;
      ran += 1;
      await runOne(record.pluginId, schedule);
    }
  }
  return ran;
}

async function runOne(pluginId: string, schedule: PluginSchedule): Promise<void> {
  const dueAt = schedule.nextRunAt;
  const db = await getDb();
  let claim: 'claimed' | 'lost' | 'absent';
  try {
    claim = await claimPluginSchedule(db, pluginId, schedule.id, dueAt);
  } catch (error) {
    // Fail CLOSED and leave the in-memory time alone: a claim that could not be
    // written must not be treated as won, and the next tick retries it.
    console.error(`[plugins] ${pluginId}: schedule "${schedule.id}" could not be claimed — ${message(error)}`);
    return;
  }
  if (claim === 'lost') {
    // Another instance owns this fire. Adopt the time it wrote, or this tick
    // would keep claiming a value the row no longer holds.
    const stored = await readPluginScheduleNext(db, pluginId, schedule.id).catch(() => undefined);
    schedule.nextRunAt = stored === undefined ? dueAt + 1 : (stored ?? Number.POSITIVE_INFINITY);
    return;
  }
  // Computed AFTER the claim, from this process's clock: a server that was down
  // for three intervals runs the job once, not three times.
  const next = advancePluginSchedule(schedule, Date.now());
  schedule.nextRunAt = next ?? Number.POSITIVE_INFINITY;
  if (claim === 'absent') {
    // A schedule declared before the table existed (or a test double): record
    // the fire we are about to run so the next tick has a row to claim.
    await insertPluginSchedule(db, pluginId, schedule.id, next).catch((error: unknown) => {
      console.error(`[plugins] ${pluginId}: schedule "${schedule.id}" could not be recorded — ${message(error)}`);
    });
  } else {
    await setPluginScheduleNext(db, pluginId, schedule.id, next).catch((error: unknown) => {
      console.error(`[plugins] ${pluginId}: schedule "${schedule.id}" could not be advanced — ${message(error)}`);
    });
  }
  try {
    await schedule.run();
  } catch (error) {
    // A plugin's schedule is plugin code: its failure is reported, never
    // rethrown into the ticker, or one broken schedule stops every other.
    console.error(`[plugins] ${pluginId}: schedule "${schedule.id}" failed — ${message(error)}`);
  }
  if (next === null) {
    // A cron expression that can never match again (a spent date) has no next
    // fire. Parking it at Infinity is honest: the schedule stays listed, and
    // the log says why it stopped.
    console.error(`[plugins] ${pluginId}: schedule "${schedule.id}" has no next fire and is stopped`);
  }
}

/** Start the clock. Idempotent: a second call is a no-op while one is running. */
export function startPluginScheduleRuntime(): void {
  const current = state();
  if (current.running) return;
  current.running = true;
  current.generation += 1;
  const generation = current.generation;

  const arm = (minimumDelay: number): void => {
    if (!current.running || current.generation !== generation) return;
    const next = nextPluginScheduleAt();
    if (next === null) return;
    if (current.timer) clearTimeout(current.timer);
    const delay = Math.max(minimumDelay, next - Date.now(), 0);
    current.timer = setTimeout(tick, delay);
    current.timer.unref();
  };

  const tick = (): void => {
    current.timer = null;
    if (!current.running || current.generation !== generation || current.ticking) return;
    current.ticking = true;
    tickPluginSchedules()
      .catch((error) => console.error('[plugins] schedule tick failed:', error))
      .finally(() => {
        current.ticking = false;
        arm(0);
      });
  };

  current.rearm = () => {
    if (!current.running || current.ticking) return;
    if (current.timer) clearTimeout(current.timer);
    arm(0);
  };
  arm(PLUGIN_SCHEDULE_FIRST_TICK_MS);
}

/** Re-read the plugin schedule set after a plugin loads or unloads. */
export function wakePluginScheduleRuntime(): void {
  state().rearm?.();
}

/** Stop the tick (shutdown, tests). */
export function stopPluginScheduleRuntime(): void {
  const current = state();
  current.running = false;
  current.generation += 1;
  current.rearm = null;
  if (current.timer) {
    clearTimeout(current.timer);
    current.timer = null;
  }
}
