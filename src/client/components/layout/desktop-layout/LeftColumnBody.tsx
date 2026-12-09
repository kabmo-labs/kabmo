/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left column's body: the rail-adjacent view, or the tab strip.
 *
 * Split out of `LeftColumn` for the per-file ceiling: the view is mounted once
 * and the column's width (including a hover preview) does the revealing.
 */
import type { ResolvedPanel } from '@/client/components/workspace/plugin-panel/catalog';
import type { PanelTabsHandle } from '@/client/hooks/workspace/panel-tabs';
import type { AgentStreamStatus } from '@/shared/lib/chat/omp/status';
import { LeftTabsColumn } from '@/client/components/layout/desktop-layout/LeftTabsColumn';
import { LeftDockView } from '@/client/components/layout/LeftDock';

export interface LeftColumnBodyProps {
  open: boolean;
  tabsMode: boolean;
  preview: string | null;
  catalog: ResolvedPanel[];
  tabs: PanelTabsHandle;
  view: string;
  onRefresh: () => void;
  onClose: () => void;
  appSettings?: Record<string, any>;
  streamStatus?: AgentStreamStatus;
  refreshKey: number;
  onOpenFile: (file: unknown) => void;
  sessionId?: string | null;
  activeProjectPath?: string | null;
  hasActiveContext: boolean;
}

export function LeftColumnBody({
  open,
  tabsMode,
  preview,
  catalog,
  tabs,
  view,
  onRefresh,
  onClose,
  appSettings = {},
  streamStatus,
  refreshKey,
  onOpenFile,
  sessionId,
  activeProjectPath,
  hasActiveContext,
}: LeftColumnBodyProps) {
  return tabsMode ? (
        <LeftTabsColumn
          catalog={catalog}
          tabs={tabs}
          view={view}
          preview={preview}
          onRefresh={onRefresh}
          onClose={onClose}
          appSettings={appSettings}
          streamStatus={streamStatus}
          refreshKey={refreshKey}
          onOpenFile={onOpenFile}
          sessionId={sessionId ?? null}
          activeProjectPath={activeProjectPath}
          hasActiveContext={hasActiveContext}
        />
      ) : (
        <LeftDockView
          className={open || preview ? 'h-full w-full' : 'hidden'}
          activeView={view}
          preview={preview}
          onClose={onClose}
          appSettings={appSettings}
          streamStatus={streamStatus}
          refreshKey={refreshKey}
          onRefresh={onRefresh}
          onOpenFile={onOpenFile}
          sessionId={sessionId ?? null}
          {...(activeProjectPath ? { rootPath: activeProjectPath } : {})}
          hasActiveContext={hasActiveContext}
        />
  );
}
