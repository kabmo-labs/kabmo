/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The host's chrome around a plugin panel that opted into it.
 *
 * A plugin that registers `chrome: 'host'` does not draw a title row: the host
 * draws the plugin's mark and name, then gives the component the rest of the
 * column. That is what makes the title identical across plugins — a kit
 * primitive can be ignored, a host-drawn header cannot.
 *
 * The header is the kit's `PanelHeader`, not a second implementation here. The
 * host and a `chrome: 'plugin'` surface therefore render the same row from the
 * same code, and the metrics cannot drift between the two contracts.
 */

import type { ComponentChildren } from 'preact';
import { PanelHeader } from '@kabmo-labs/kabmo-ui/components';
import { PanelMark } from '@/client/components/common/panel-mark';

interface PluginPanelChromeProps {
  /** The panel key (`plugin:<id>:<slot>`), which is what `PanelMark` hues by. */
  panelId: string;
  title: string;
  iconUrl?: string;
  color?: string;
  /** False in the phone's drawer, which already draws a tab strip above it. */
  showTitle: boolean;
  children: ComponentChildren;
}

export function PluginPanelChrome({
  panelId,
  title,
  iconUrl,
  color,
  showTitle,
  children,
}: PluginPanelChromeProps) {
  return (
    <div data-plugin-chrome="" class="flex h-full min-h-0 w-full flex-col bg-paper text-ink">
      <PanelHeader
        title={title}
        show={showTitle}
        icon={
          <PanelMark
            className="inline-flex flex-none"
            panelId={panelId}
            builtin={false}
            name={title}
            {...(iconUrl ? { iconUrl } : {})}
            {...(color ? { color } : {})}
            size={14}
          />
        }
      />
      <div class="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
