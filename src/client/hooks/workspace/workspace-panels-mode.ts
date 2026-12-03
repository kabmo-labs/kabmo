/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The folder workspace session's opening rule.
 *
 * The chat is a normal chat column here (it draws the new-chat composer for the
 * folder); this hook only restores the folder's last right-panel view, or Files
 * the first time, and reveals the column on a repeat press.
 *
 * Opening is deliberately edge-triggered per session id.
 */

import { useEffect, useRef } from 'preact/hooks';
import { useSessionStateContext } from '@/client/hooks/workspace/session-state/context';
import { useKabmoEvent } from '@/client/hooks/ui/window-event';
import { getSessionValue } from '@/shared/lib/workspace/session-state/store';
import { DEFAULT_RIGHT_PANEL_TYPE } from '@/shared/lib/workspace/right-panels';
import {
  WORKSPACE_PANELS_OPEN_EVENT,
  isWorkspaceSessionId,
  workspaceFolderIdFromSessionId,
} from '@/shared/lib/workspace/workspace-session';

export interface WorkspacePanelsModeOptions {
  sessionId: string | null;
  /** Bring the right side on screen, including a globally hidden one. */
  revealPanel: () => void;
  /** Select a view and open its tab in `tabs` navigation. */
  requestPanel: (panel: string) => void;
}

export interface WorkspacePanelsMode {
  active: boolean;
  /** The folder this session belongs to, or null for a real chat. */
  folderId: string | null;
}

export function useWorkspacePanelsMode({
  sessionId,
  revealPanel,
  requestPanel,
}: WorkspacePanelsModeOptions): WorkspacePanelsMode {
  const active = isWorkspaceSessionId(sessionId);
  const folderId = workspaceFolderIdFromSessionId(sessionId);
  const { ready } = useSessionStateContext();
  const openedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!active || !ready || !sessionId) return;
    if (openedRef.current === sessionId) return;
    openedRef.current = sessionId;
    // Read the STORE, not the hook's fallback: `files` is the default for a
    // folder that never picked a view, and a stored view must survive.
    const stored = getSessionValue<string>(sessionId, 'layout.activeRightPanel');
    requestPanel(stored ?? DEFAULT_RIGHT_PANEL_TYPE);
    revealPanel();
  }, [active, ready, sessionId, requestPanel, revealPanel]);

  useKabmoEvent(WORKSPACE_PANELS_OPEN_EVENT, (event) => {
    if (!active || !ready || !sessionId) return;
    const requested = workspaceFolderIdFromSessionId(sessionId);
    const detail = (event as CustomEvent<{ folderId?: string }>).detail;
    if (detail?.folderId && detail.folderId !== requested) return;
    const stored = getSessionValue<string>(sessionId, 'layout.activeRightPanel');
    requestPanel(stored ?? DEFAULT_RIGHT_PANEL_TYPE);
    revealPanel();
  });

  return {
    active,
    folderId,
  };
}
