/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The three MERGES the session list performs on a server snapshot, split out of
 * `session-list.tsx` so the provider stays under the repo's size ceiling.
 *
 * Each one is a pure folder array in, folder array out, and each has the same
 * contract: return the SAME array when nothing moved. That identity is what the
 * sidebar's memo chain (filter, sort, pending overlay) keys on — returning a
 * fresh array per activity frame re-sorted 731 rows for a stamp that had not
 * changed.
 */

import type { SessionItemData, WorkspaceFolderData } from '@/shared/types';
import type { SidebarActivityPayload, SidebarStatusEntry, SidebarStatusPayload } from '@kabmo-labs/kabmo-app-contracts/realtime';
import { compareSessions } from '@kabmo-labs/kabmo-workspace/sidebar/sidebar-sort';

/** Whether a status entry would leave this row exactly as it is. */
function sameVolatile(session: SessionItemData, volatile: SidebarStatusEntry): boolean {
  if (volatile.streamStatus !== undefined && session.streamStatus !== volatile.streamStatus) return false;
  if (volatile.awaitingInput !== undefined && session.awaitingInput !== volatile.awaitingInput) return false;
  if (volatile.runFailure !== undefined && session.runFailure !== volatile.runFailure) return false;
  if (volatile.runStartedAt !== undefined && session.runStartedAt !== volatile.runStartedAt) return false;
  if (volatile.runModel !== undefined) {
    const current = session.runModel;
    if (!current || current.provider !== volatile.runModel.provider || current.modelId !== volatile.runModel.modelId) {
      return false;
    }
  }
  return true;
}

/**
 * Merge a structure payload with the volatile map, by session id.
 *
 * A row that did not move keeps its object, and a folder whose rows all did the
 * same keeps ITS object; a publish that changes nothing returns the input array.
 * The sidebar's memo chain (filter, sort, pending overlay) keys on that
 * identity, and a status flip publishes on every stream write — cloning all 731
 * rows for a stamp that did not change is what made every run re-render the
 * whole list.
 */
export function mergeStatus(
  folders: WorkspaceFolderData[],
  status: SidebarStatusPayload | null,
): WorkspaceFolderData[] {
  if (!status) return folders;
  let changed = false;
  const merged = folders.map((folder) => {
    let folderChanged = false;
    const sessions = (folder.sessions ?? []).map((session) => {
      const volatile = status[String(session.id)];
      if (!volatile || sameVolatile(session, volatile)) return session;
      folderChanged = true;
      return { ...session, ...volatile };
    });
    if (!folderChanged) return folder;
    changed = true;
    return { ...folder, sessions };
  });
  return changed ? merged : folders;
}

/**
 * Advance each row's live fields from the activity payload.
 *
 * `sidebar:activity` carries only the RUNNING sessions (see its doc), so an id
 * it does not name keeps whatever the structure gave it. Three rules, each of
 * which is a way this can go wrong:
 *
 *   - the `updated_at` comparison is what makes two sources safe to
 *     interleave: the structure is re-scanned at every turn boundary and may
 *     already carry a stamp this payload has not caught up with, and a late
 *     activity frame must never move a row BACKWARDS (that reorders the
 *     sidebar under the reader);
 *   - `hasSubagents` only ever turns ON, because the payload is a live read of
 *     what is on disk and a subagent transcript does not disappear when its run
 *     ends — a `false` here is "not seen yet", not "none exist";
 *   - nothing else is touched. Every other field of a row changes on a
 *     STRUCTURAL event, and those publish the structure for their own reason.
 *
 * A row whose stamp moved is also REORDERED inside its folder: the sidebar's
 * order is activity, newest first, and a mid-turn append publishes no
 * structure. Without the sort the stamp advanced while the row stayed where
 * it was — a chat still streaming sat below rows it had outrun.
 */
export function mergeActivity(
  folders: WorkspaceFolderData[],
  activity: SidebarActivityPayload | null,
): WorkspaceFolderData[] {
  if (!activity) return folders;
  let changed = false;
  const merged = folders.map((folder) => {
    let folderChanged = false;
    const sessions = (folder.sessions ?? []).map((session) => {
      const live = activity[String(session.id)];
      if (!live) return session;
      const updated_at = live.updatedAt && isNewerStamp(live.updatedAt, session.updated_at)
        ? live.updatedAt
        : session.updated_at;
      const hasSubagents = session.hasSubagents || live.hasSubagents === true;
      if (updated_at === session.updated_at && hasSubagents === Boolean(session.hasSubagents)) return session;
      folderChanged = true;
      return { ...session, updated_at, hasSubagents };
    });
    if (!folderChanged) return folder;
    changed = true;
    // The shared comparator is the server's own rule, including pins: an
    // activity frame must not push a pinned row back down.
    sessions.sort(compareSessions);
    return { ...folder, sessions };
  });
  // A stable identity matters: the sidebar's own `useMemo` chain (filter, sort,
  // pending overlay) keys on this array, and returning a fresh one per activity
  // frame would re-sort 731 rows for a stamp that did not move.
  return changed ? merged : folders;
}

/** Whether `next` is a later ISO stamp than `current`. An absent current is older. */
export function isNewerStamp(next: string, current?: string): boolean {
  if (!current) return true;
  const nextMs = Date.parse(next);
  const currentMs = Date.parse(current);
  // An unparseable value on either side is not evidence of a newer stamp; the
  // structure's own field stays authoritative.
  if (!Number.isFinite(nextMs) || !Number.isFinite(currentMs)) return false;
  return nextMs > currentMs;
}

