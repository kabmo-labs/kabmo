/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's toolbar: the shared repo scope and a rescan.
 *
 * The title row is the HOST's (`chrome: 'host'`), so this file no longer draws
 * one. The rescan sits beside the picker because it acts on the WHOLE listing —
 * every group — not on the repo the picker just set.
 */

import { RepoPicker, type RepoScopeHandle } from '@kabmo-labs/kabmo-ui';
import { PanelToolbar, RefreshButton } from '@kabmo-labs/kabmo-ui/components';

export interface PanelHeaderProps {
  /** The shared nested-repo scope, from `useRepoScope()`. */
  scope: RepoScopeHandle;
  onRefresh: () => void;
}

export function PanelHeader({ scope, onRefresh }: PanelHeaderProps) {
  return (
    <PanelToolbar>
      <RepoPicker scope={scope} className="min-w-0" />
      <RefreshButton label="Rescan this repository" onClick={onRefresh} className="ml-auto" />
    </PanelToolbar>
  );
}
