/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left column under the `tabs` navigation: its strip, the pinned session
 * list, and the view the strip keeps mounted.
 *
 * The column itself keeps the panel, the top bar, the footer and the modals;
 * this is only the body a tab strip draws, so the column file can stay under
 * the per-file ceiling without moving the strip's rules somewhere they cannot
 * be read beside it.
 */

import type { PanelTabsHandle } from '@/client/hooks/workspace/panel-tabs';
import type { ResolvedPanel } from '@/client/components/workspace/plugin-panel/catalog';
import { PanelTabsColumn } from '@/client/components/workspace/panel-tabs';
import { LeftDockView } from '@/client/components/layout/LeftDock';
import { SESSIONS_VIEW_ID } from '@/shared/lib/workspace/left-dock';
import type { AgentStreamStatus } from '@/shared/lib/chat/omp/status';

interface LeftTabsColumnProps {
  catalog: ResolvedPanel[];
  tabs: PanelTabsHandle;
  /** The stored selection; the strip's own active tab wins over it. */
  view: string;
  /**
   * A hover preview: draw this view in place of the strip's active one. The
   * strip and its tabs are untouched; leaving the card returns to the stored
   * view.
   */
  preview?: string | null;
  onRefresh: () => void;
  onClose: () => void;
  appSettings?: Record<string, any>;
  streamStatus?: AgentStreamStatus;
  refreshKey: number;
  onOpenFile?: (file: unknown) => void;
  sessionId?: string | null;
  activeProjectPath?: string | null;
  hasActiveContext: boolean;
}

export function LeftTabsColumn({
  catalog,
  tabs,
  view,
  preview = null,
  onRefresh,
  onClose,
  appSettings,
  streamStatus,
  refreshKey,
  onOpenFile,
  sessionId,
  activeProjectPath,
  hasActiveContext,
}: LeftTabsColumnProps) {
  return (
    <PanelTabsColumn
      catalog={catalog}
      tabs={tabs}
      pinned={SESSIONS_VIEW_ID}
      homeTitle="Panel kiri"
    >
      <LeftDockView
        className="w-full h-full"
        // The strip's own selection, not the stored one it syncs into: reading
        // `view` here would make the body lag the chip by one render, which is
        // visible as a chip that looks selected over the previous view.
        activeView={tabs.active ?? view}
        preview={preview}
        onClose={onClose}
        appSettings={appSettings}
        streamStatus={streamStatus}
        refreshKey={refreshKey}
        onRefresh={onRefresh}
        {...(onOpenFile ? { onOpenFile } : {})}
        sessionId={sessionId ?? null}
        {...(activeProjectPath ? { rootPath: activeProjectPath } : {})}
        hasActiveContext={hasActiveContext}
        tabsMode
      />
    </PanelTabsColumn>
  );
}
