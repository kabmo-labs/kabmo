/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The left dock's rail, with the toggle rule both desktop columns share.
 *
 * Clicking the view that is already on screen closes the column; any other
 * click selects a view and opens it. The left column can afford the toggle
 * because a closed rail column keeps its rail on screen
 * (`resolveLeftPanelCard`), so the mark that closed it is the way back.
 *
 * The rule is kept out of `onSelectView`: a panel DROPPED on the column also
 * selects through that callback, and dropping the view already on screen must
 * not collapse the column the user just dropped onto.
 */

import { ActivityBar } from '@/client/components/layout/ActivityBar';
import { resolveRailClick } from '@/client/hooks/workspace/panel-rail';

interface LeftRailProps {
  /** The view the dock shows. */
  view: string;
  /** Whether the column (not just the rail) is on screen. */
  open: boolean;
  onSelectView: (view: string) => void;
  onCollapse: () => void;
  hasActiveContext: boolean;
  activeProjectPath?: string | null;
}

export function LeftRail({ view, open, onSelectView, onCollapse, hasActiveContext, activeProjectPath }: LeftRailProps) {
  const select = (panel: string) => {
    if (resolveRailClick({ panel, activePanel: view, open }) === 'collapse') {
      onCollapse();
      return;
    }
    onSelectView(panel);
  };

  return (
    <ActivityBar
      side="left"
      activePanel={view}
      onChangePanel={select}
      isPanelOpen={open}
      hasActiveContext={hasActiveContext}
      activeProjectPath={activeProjectPath}
    />
  );
}
