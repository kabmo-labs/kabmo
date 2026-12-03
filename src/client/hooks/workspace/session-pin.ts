/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One session's pin toggle, read from the sidebar's own payload and written to
 * `/api/sessions/:id/pin`.
 *
 * The menu offers this on every real row, so the state must come from the same
 * list the row is drawn from — a local flag would disagree with the sorted
 * payload the moment another tab or a reload landed. The write is followed by
 * a refresh: the server also publishes `sidebar-structure`, but a page whose
 * realtime socket is down still has to see the row move.
 */

import { useSidebarData } from '@/client/hooks/chat/omp/session-list';
import { useToasts } from '@/client/hooks/ui/toasts';

export interface SessionPinHandle {
  /** False for a pending `new-…` row, which has no persisted session yet. */
  canPin: boolean;
  isPinned: boolean;
  /** Toggle the stored preference, reporting a refusal in words. */
  toggle: () => void;
}

export function useSessionPin(sessionId?: string | number): SessionPinHandle {
  const { folders, refresh } = useSidebarData();
  const { pushToast } = useToasts();
  const key = sessionId === undefined ? '' : String(sessionId);
  const canPin = key !== '' && !key.startsWith('new-');
  const isPinned = canPin && folders.some((folder) => (
    (folder.sessions ?? []).some((session) => String(session.id) === key && session.isPinned === true)
  ));

  const toggle = () => {
    if (!canPin) return;
    const next = !isPinned;
    void (async () => {
      try {
        const body = new FormData();
        body.set('pinned', String(next));
        const res = await fetch(`/api/sessions/${encodeURIComponent(key)}/pin`, { method: 'POST', body });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          pushToast(data.error || `Could not ${next ? 'pin' : 'unpin'} the session (HTTP ${res.status}).`, 'error');
          return;
        }
        refresh();
      } catch (error) {
        pushToast(error instanceof Error ? error.message : String(error), 'error');
      }
    })();
  };

  return { canPin, isPinned, toggle };
}
