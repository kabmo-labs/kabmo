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

import { ActivityBar } from '@/client/components/layout/activity-bar';
import { resolveRailClick } from '@/client/hooks/workspace/panel-rail';
import type { PanelPeekHandle } from '@/client/hooks/workspace/panel-peek';

interface LeftRailProps {
  /** The view the dock shows. */
  view: string;
  /** Whether the column (not just the rail) is on screen. */
  open: boolean;
  onSelectView: (view: string) => void;
  onCollapse: () => void;
  hasActiveContext: boolean;
  activeProjectPath?: string | null;
  /** Hover preview: hovering a mark shows its view until the pointer leaves. */
  peek: PanelPeekHandle;
  /** The view the preview is drawing, when there is one. */
  preview?: string | null;
}

export function LeftRail({ view, open, onSelectView, onCollapse, hasActiveContext, activeProjectPath, peek, preview = null }: LeftRailProps) {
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
      preview={preview}
      onChangePanel={select}
      isPanelOpen={open}
      hasActiveContext={hasActiveContext}
      activeProjectPath={activeProjectPath}
      onPeekIntent={(panel) => peek.intent('left', panel)}
      onPeekIntentCancel={peek.cancelIntent}
    />
  );
}
