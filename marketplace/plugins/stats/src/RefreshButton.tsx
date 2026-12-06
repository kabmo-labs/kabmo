/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The panel's refresh control: the name, the tooltip and the busy policy.
 *
 * The mark itself is the kit's `RefreshButton` — the same `RefreshCw` geometry
 * and `lucide-refresh-cw` key the host draws, so the colour icon mode tints it
 * exactly like a built-in panel's. This wrapper only adds what is specific to
 * Stats: its accessible name, its "take a sample now" tooltip, and the
 * `disabled` state that stops a second click queueing a sample mid-flight.
 */

import { RefreshButton as KitRefreshButton } from '@kabmo-labs/kabmo-ui/components';

interface RefreshButtonProps {
  onRefresh: () => void;
  refreshing: boolean;
  /** Extra classes on the button, for a caller placing it in its own row. */
  className?: string;
}

export function RefreshButton({ onRefresh, refreshing, className = '' }: RefreshButtonProps) {
  return (
    <KitRefreshButton
      label="Refresh stats"
      title="Take a sample now"
      onClick={onRefresh}
      busy={refreshing}
      disabled={refreshing}
      className={className}
    />
  );
}
