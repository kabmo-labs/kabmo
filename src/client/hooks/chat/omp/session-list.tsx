/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Client-side session-list provider. Reads the sidebar from the unified
 * realtime socket and exposes it through a context so every consumer (desktop
 * sidebar, mobile sidebar, chat timeline, layout headers) shares one value.
 *
 * Two topics, because the two halves change at completely different rates:
 *
 *   - `sidebar` carries the STRUCTURE (folders, their sessions, the sort
 *     order). Producing it runs a full omp JSONL discovery scan, so the server
 *     publishes it only when a session or folder is added or removed.
 *   - `sidebar:status` carries the VOLATILE fields (`streamStatus`,
 *     `awaitingInput`, `runModel`). One SQLite read, published on every
 *     stream-status write — which is what used to be the 8s stream poll and the
 *     30s idle poll.
 *
 * One overlay rides on top, and it can only REMOVE a status: the seen-strip
 * (a one-shot terminal badge this mount already acked), from
 * `sidebar-overlay.ts`. `stream` itself is never invented here — the server's
 * row is the only source, so a run in flight cannot outlive its own row.
 */

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { createContext } from 'preact/compat';
import type { ReactNode } from 'preact/compat';
import { useRealtimeTopic } from '@/client/hooks/ui/realtime';
import { useSidebarFullReload } from '@/client/hooks/chat/omp/sidebar-reload';
import { useNotificationEvents } from '@/client/hooks/ui/notification-events';

import { realtimeClient } from '@/shared/lib/realtime/client';
import {
  TOPIC_SIDEBAR,
  TOPIC_SIDEBAR_ACTIVITY,
  TOPIC_SIDEBAR_STATUS,
  accountSidebarActivityTopic,
  accountSidebarStatusTopic,
  accountSidebarTopic,
} from '@/shared/lib/realtime/protocol';
import { useAccount } from '@/client/hooks/ui/auth';
import {
  applySeenStrip,
  SESSION_TITLE_HINT_SIGNAL,
} from '@/client/hooks/chat/omp/sidebar-overlay';
import { subscribeClientSignal } from '@/client/lib/signals';
import { buildSidebarSessionStatus } from '@/client/hooks/chat/omp/session-statuses';
import type { WorkspaceFolderData } from '@/shared/types';
import type { SidebarActivityPayload, SidebarPayload, SidebarStatusPayload } from '@kabmo-labs/kabmo-app-contracts/realtime';

/** Re-exported so a consumer (and a test) names the shape without reaching
 *  into a server module for it. */
export type { SidebarActivityPayload, SidebarPayload, SidebarStatusPayload };

export interface SidebarDataHandle {
  folders: WorkspaceFolderData[];
  isMock: boolean;
  /** True only before the first snapshot lands — drives the skeleton. */
  initializing: boolean;
  /**
   * The first snapshot never arrived and the channel is not connected: the
   * list has no data and no answer is coming on its own.
   *
   * This is what separates "still loading" from "failed", and before it existed
   * the sidebar could only tell them apart by waiting — measured with `/api/**`
   * aborted, the skeleton was still drawn after seven seconds with no message,
   * no retry and no `role="alert"`. A UI that cannot say "this did not work" is
   * an unfinished UI, so the state is a field rather than an inferred flag.
   */
  failed: boolean;
  /** True when the socket is down or a sequence gap was seen. */
  stale: boolean;
  /**
   * Ask the server for fresh snapshots of both topics. A call arriving while a
   * snapshot is in flight is coalesced by the transport, so this is safe to
   * call from a click and from an effect alike.
   */
  refresh: () => void;
  /**
   * User-initiated refresh: the same request as `refresh`, but it raises
   * `refreshing` until the next snapshot lands, so a toolbar button can spin
   * while it runs. The background paths deliberately never raise the flag — a
   * spinner that turns on by itself reads as a broken list.
   */
  refreshNow: () => void;
  /** True while a `refreshNow` is waiting on its snapshot. */
  refreshing: boolean;
  /**
   * The indicator a toolbar button should render: a user's `refreshNow` in
   * flight, OR a beat after any structure push landed — a tool call advances
   * the list too, and the button must show it moved without the user asking.
   */
  isRefreshing: boolean;
  /**
   * Mark a session's one-shot terminal badge as seen NOW: strips the check
   * optimistically for this mount and POSTs the server ack. No-op unless the
   * session currently carries a terminal (`finish`/`abort`) status.
   */
  markSeen: (sessionId: number | string) => void;
  /** True when markSeen already ran for this session on this mount. */
  hasSeen: (sessionId: number | string) => boolean;
  /**
   * The authoritative `sessionId → streamStatus` map, merged from the
   * `sidebar:status` topic and already carrying the seen-strip. This is the
   * ONLY run-in-flight source: the server writes the `stream` row at prompt
   * dispatch, so the sidebar's spinner and the chat's generating indicator
   * read the same answer.
   */
  streamStatusMap: Record<string, 'stream' | 'finish' | 'abort'>;
  /**
   * Epoch ms each LIVE run entered `stream`, keyed like `streamStatusMap`.
   *
   * A separate map rather than a richer status value: every consumer compares
   * the status to the literal `'stream'`, and widening that map would make
   * those comparisons silently truthy for a terminal badge. Built from the same
   * payload at the same moment, so the two cannot describe different runs.
   */
  runStartedAtMap: Record<string, number>;
  /**
   * Text the user just sent for this session, shown by the sidebar's
   * PLACEHOLDER row while omp's transcript scan cannot name the session yet
   * (omp creates the file only at the first assistant message). Undefined once
   * the real row exists — the placeholder is not drawn then.
   */
  titleHint: (id: number | string | null | undefined) => string | undefined;
}

const SidebarDataContext = createContext<SidebarDataHandle | null>(null);

import { mergeActivity, mergeStatus } from '@/client/hooks/chat/omp/session-merges';

export function SidebarDataProvider({ children, initialFolders = [] }: { children: ReactNode; initialFolders?: WorkspaceFolderData[] }) {
  const account = useAccount();
  const structureTopic = account ? accountSidebarTopic(account.id) : TOPIC_SIDEBAR;
  const statusTopic = account ? accountSidebarStatusTopic(account.id) : TOPIC_SIDEBAR_STATUS;
  const activityTopic = account ? accountSidebarActivityTopic(account.id) : TOPIC_SIDEBAR_ACTIVITY;
  const structure = useRealtimeTopic<SidebarPayload>(structureTopic);
  const status = useRealtimeTopic<SidebarStatusPayload>(statusTopic);
  const activity = useRealtimeTopic<SidebarActivityPayload>(activityTopic);

  // "Loading" is only true while an answer is still plausible. The channel
  // reports its own verdict, so a socket that closed before the first snapshot
  // is a FAILED read rather than an eternal skeleton: measured with `/api/**`
  // aborted, the drawer drew placeholders forever with nothing on screen saying
  // why and no control to try again.
  const failed = structure.data === null && structure.status === 'closed';

  // Session ids whose badge the user has already dismissed on this mount.
  // Optimistic strip: keeps the click→disappearance instant and stops the
  // pending ack effect in useSessionStatusAck from double-POSTing.
  const seenRef = useRef<Set<string>>(new Set());
  // Text the user just sent, by session id — shown by the placeholder row until
  // omp's transcript scan can name the session (its file appears only at the
  // first assistant message). Dropped when the real row arrives.
  const titleHintRef = useRef<Map<string, string>>(new Map());
  // The refs above are deliberately not reactive; this bumps a render when one
  // of them changes so the overlays below re-apply. Read only as a dependency.
  const [overlayVersion, setOverlayVersion] = useState(0);

  const folders = useMemo(
    () => mergeActivity(mergeStatus(structure.data?.folders ?? initialFolders, status.data), activity.data),
    [structure.data, status.data, activity.data, initialFolders],
  );
  const isMock = structure.data?.isMock ?? false;
  const initializing = structure.data === null;

  // The text the user just sent, for the placeholder row that stands in until
  // omp's transcript scan can name the session.
  useEffect(() => subscribeClientSignal(SESSION_TITLE_HINT_SIGNAL, (detail) => {
    // Trimmed here as well as at the dispatcher: a whitespace-only title would
    // render as a blank placeholder row, which is worse than showing the
    // timestamped default it stands in for.
    const title = detail?.title?.trim();
    if (!detail?.sessionId || !title) return;
    const key = String(detail.sessionId);
    if (titleHintRef.current.get(key) === title) return;
    titleHintRef.current.set(key, title);
    setOverlayVersion((v) => v + 1);
  }), []);

  // A hint lives only until omp's transcript scan surfaces the session; the
  // real row carries the real title, and the placeholder is not drawn.
  useEffect(() => {
    if (!status.data || titleHintRef.current.size === 0) return;
    const listed = new Set<string>();
    for (const folder of folders) {
      for (const session of folder.sessions ?? []) listed.add(String(session.id));
    }
    let dropped = false;
    for (const key of titleHintRef.current.keys()) {
      if (listed.has(key)) {
        titleHintRef.current.delete(key);
        dropped = true;
      }
    }
    if (dropped) setOverlayVersion((v) => v + 1);
  }, [status.data, folders]);

  const refresh = useCallback(() => {
    realtimeClient.refresh(structureTopic);
    realtimeClient.refresh(statusTopic);
    // The activity stamps are what a tool call advances, so a manual refresh
    // that skipped them would re-read the list and leave its labels where they
    // were.
    realtimeClient.refresh(activityTopic);
  }, [structureTopic, statusTopic, activityTopic]);

  // A live run is the only time an out-of-band write needs the reconciliation
  // beat; with nothing running the watcher and status pushes are enough.
  const hasLiveRun = Object.values(status.data ?? {}).some((entry) => entry.streamStatus === 'stream');
  useSidebarFullReload(refresh, hasLiveRun);

  // The spinner follows a user's click only: it is raised here and lowered when
  // the next structure snapshot arrives (the status snapshot may land first, and
  // the list is what the user is looking at).
  const [refreshing, setRefreshing] = useState(false);
  const refreshNow = useCallback(() => {
    setRefreshing(true);
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (refreshing) setRefreshing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [structure.data]);

  // A background push — every tool call advances a live session's activity —
  // pulses the topic's own indicator, so the toolbar button spins for it too.
  // Without this the list moved with nothing on screen saying so.
  const isRefreshing = refreshing || structure.refreshing || activity.refreshing;

  // Every system banner the server records, in every session — including one
  // this tab never opened. The events are decided by the server (see
  // `hooks/ui/notification-events`), not inferred from this list, so a page that
  // was frozen while they happened cannot replay them as a burst.
  useNotificationEvents();

  const markSeen = useCallback((sessionId: number | string) => {
    const key = String(sessionId);
    const current = folders
      .flatMap((f) => f.sessions ?? [])
      .find((s) => String(s.id) === key)?.streamStatus;
    // Only terminal badges ack; `stream` rows must survive until agent_end.
    if (!current || current === 'stream' || seenRef.current.has(key)) return;
    seenRef.current.add(key);
    setOverlayVersion((v) => v + 1);
    fetch(`/api/sessions/${encodeURIComponent(key)}/stream-seen`, { method: 'POST' })
      .catch(() => {
        // Server still owns the badge; the next open re-acks.
        seenRef.current.delete(key);
        setOverlayVersion((v) => v + 1);
      });
  }, [folders]);

  const value = useMemo<SidebarDataHandle>(() => {
    const seen = seenRef.current;
    // A session that streams again earns a fresh badge lifecycle: forget the
    // ack from an earlier run. Without this, a session opened with a terminal
    // badge stays stripped for the whole mount — its spinner never renders no
    // matter how many snapshots arrive, and only a page reload (fresh mount)
    // brings it back.
    if (seen.size) {
      for (const folder of folders) {
        for (const session of folder.sessions ?? []) {
          if (session.streamStatus === 'stream') seen.delete(String(session.id));
        }
      }
    }
    // The authoritative status map. Built from the merged folders AND the raw
    // status payload, because a session the structure has not scanned yet (a
    // fresh spawn: omp writes its file only at the first assistant message) has
    // no row to merge onto — its `stream` row is in the payload all the same,
    // and the sidebar's PLACEHOLDER row needs it to draw a spinner.
    const streamStatusMap = buildSidebarSessionStatus(folders);
    for (const [id, entry] of Object.entries(status.data ?? {})) {
      if (entry.streamStatus) streamStatusMap[id] = entry.streamStatus;
    }
    // The start of each live run, from the same two sources and in the same
    // pass: a row's clock must not restart when the structure scan catches up
    // with a run the status payload already named.
    const runStartedAtMap: Record<string, number> = {};
    for (const folder of folders) {
      for (const session of folder.sessions ?? []) {
        if (session.streamStatus === 'stream' && typeof session.runStartedAt === 'number') {
          runStartedAtMap[String(session.id)] = session.runStartedAt;
        }
      }
    }
    for (const [id, entry] of Object.entries(status.data ?? {})) {
      if (entry.streamStatus === 'stream' && typeof entry.runStartedAt === 'number') {
        runStartedAtMap[id] = entry.runStartedAt;
      }
    }
    // The one overlay: a one-shot terminal badge this mount already acked. It
    // can only REMOVE a status — `stream` itself is never invented client-side,
    // so the spinner and the generating indicator stop when the server's row
    // says the run is over, and never a moment later.
    const stripped = applySeenStrip(folders, seen);
    for (const key of seen) {
      if (streamStatusMap[key] && streamStatusMap[key] !== 'stream') delete streamStatusMap[key];
    }
    return {
      folders: stripped,
      streamStatusMap,
      runStartedAtMap,
      isMock,
      initializing,
      failed,
      stale: structure.stale || status.stale,
      refresh,
      refreshNow,
      refreshing,
      isRefreshing,
      markSeen,
      hasSeen: (id) => seen.has(String(id)),
      titleHint: (id) => (id === null || id === undefined ? undefined : titleHintRef.current.get(String(id))),
    };
    // `overlayVersion` is the re-render trigger for the two refs above.
  }, [folders, status.data, isMock, initializing, failed, structure.stale, status.stale, structure.refreshing, refresh, refreshNow, refreshing, isRefreshing, markSeen, overlayVersion]);

  return <SidebarDataContext.Provider value={value}>{children}</SidebarDataContext.Provider>;
}

/**
 * Context accessor with a graceful fallback for consumers mounted outside the
 * provider (keeps legacy prop-driven trees working during the transition).
 */
export function useSidebarData(): SidebarDataHandle {
  const value = useContext(SidebarDataContext);
  if (value) return value;
  return {
    folders: [],
    streamStatusMap: {},
    runStartedAtMap: {},
    isMock: false,
    initializing: true,
    // No provider means no channel was ever asked; claiming a failure would be
    // a guess, and the honest state is still "loading".
    failed: false,
    stale: false,
    refresh: () => {},
    refreshNow: () => {},
    refreshing: false,
    isRefreshing: false,
    markSeen: () => {},
    hasSeen: () => false,
    titleHint: () => undefined,
  };
}
