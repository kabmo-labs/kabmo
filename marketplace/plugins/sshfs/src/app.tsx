/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The app half: one panel, and no background work in the browser.
 *
 * The server half owns the connections and the MCP child owns an agent's
 * calls; nothing here has to run while the panel is closed, so there is no
 * navbar readout and no content script.
 */

import { definePluginApp } from '@kabmo-labs/kabmo-sdk/app';
import { SshFsPanel } from './panel/index';

export default definePluginApp((app) => {
  app.rightPanel({
    id: 'browser',
    title: 'SSH FS',
    component: SshFsPanel,
    // The host draws the title row; the panel owns its toolbar and split.
    chrome: 'host',
    // A mount rail (192 px) plus a readable listing.
    minWidth: 420,
  });
});
