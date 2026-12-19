/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The sidebar's full-reload beat: one request for every topic per interval.
 *
 * The filesystem watcher already announces new/deleted session files, and the
 * status topic pushes run changes, so a beat is only needed while a run is
 * LIVE — when an out-of-band write (a second Kabmo instance, a CLI-driven run,
 * omp writing a session file late) can move a row without a push reaching this
 * client. With no live run it reschedules the structure scan for nothing.
 *
 * The transport coalesces a request that arrives while a snapshot is in
 * flight, so a slow scan cannot queue snapshots behind each other.
 */

import { useEffect } from 'preact/hooks';

/** How often the sidebar re-reads the whole list while a run is live. */
export const SIDEBAR_FULL_RELOAD_MS = 15_000;

/** Re-read every sidebar topic on a fixed beat while a run is live and visible. */
export function useSidebarFullReload(refresh: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      refresh();
    }, SIDEBAR_FULL_RELOAD_MS);
    return () => clearInterval(timer);
  }, [refresh, enabled]);
}
