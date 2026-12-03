/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's folder-workspace button: write the folder's synthetic session id
 * and bring its panel drawer forward.
 *
 * The drawer is a SCREEN, so the URL write alone is not enough. Two paths open
 * it: the button press (which may be a repeat on the current folder) and a
 * settled session id after a reload or a cold restore. Both seed Files when the
 * folder has never picked a drawer view, because under `tabs` navigation the
 * fallback alone lands on the catalog.
 */

import { useCallback, useEffect, useRef } from 'preact/hooks';
import type { SetSearchParams } from '@/client/lib/router/search-params';
import { workspaceSessionParams } from '@/client/lib/router/branch-params';
import type { MobileDrawerReveals, MobileScreen } from '@/client/components/mobile/mobile-drawer-reveals';
import { getSessionValue, setSessionKey } from '@/shared/lib/workspace/session-state/store';
import { DEFAULT_RIGHT_PANEL_TYPE } from '@/shared/lib/workspace/right-panels';
import {
  isWorkspaceSessionId,
  workspaceSessionId,
} from '@/shared/lib/workspace/workspace-session';

export interface MobileWorkspacePanelsOptions {
  /** The settled session id from `SessionStateProvider`. */
  stateSessionId: string;
  drawers: MobileDrawerReveals;
  setSearchParams: SetSearchParams;
  setCurrentScreen: (screen: MobileScreen) => void;
}

export function useMobileWorkspacePanels({
  stateSessionId,
  drawers,
  setSearchParams,
  setCurrentScreen,
}: MobileWorkspacePanelsOptions): (folderId: number) => void {
  const handleOpenWorkspacePanels = useCallback(
    (folderId: number) => {
      const workspaceId = workspaceSessionId(folderId);
      if (getSessionValue(workspaceId, 'layout.mobileRightPanel') === undefined) {
        setSessionKey(workspaceId, 'layout.mobileRightPanel', DEFAULT_RIGHT_PANEL_TYPE);
      }
      setSearchParams(prev => workspaceSessionParams(prev, folderId), { replace: true });
      if (stateSessionId === workspaceId) drawers.openRightDrawer();
      else setCurrentScreen('right');
    },
    [stateSessionId, drawers, setSearchParams, setCurrentScreen],
  );

  // A workspace session opens on its panels, from a reload or a cold restore:
  // in `tabs` mode the drawer otherwise lands on its catalog. Keyed by the
  // SETTLED session id, not the just-written URL param.
  const revealedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isWorkspaceSessionId(stateSessionId)) {
      revealedRef.current = null;
      return;
    }
    if (revealedRef.current === stateSessionId) return;
    revealedRef.current = stateSessionId;
    if (getSessionValue(stateSessionId, 'layout.mobileRightPanel') === undefined) {
      setSessionKey(stateSessionId, 'layout.mobileRightPanel', DEFAULT_RIGHT_PANEL_TYPE);
    }
    drawers.openRightDrawer();
  }, [stateSessionId, drawers]);

  return handleOpenWorkspacePanels;
}
