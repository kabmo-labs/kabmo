/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The host chrome contract, measured in a real browser.
 *
 * The static test (`plugin-ui-contract.test.ts`) proves the source does not
 * name a banned control; this spec proves the assembled panel actually renders
 * the shared frame: exactly one header, 40px, uppercase 12px, no plugin-drawn
 * header, and no native select/checkbox inside the panel body.
 *
 * All six bundled plugins are installed: a metrics panel (Stats), a list panel
 * (Actions), a board (Kanban), a command list (Runner), a forge (Forge) and a
 * simple readout (Session Info). Mock mode is enough — chrome is host-rendered before any
 * data arrives, which is the point: an empty panel still has the frame.
 */

import { test, expect, openApp } from '../fixtures/app';
import { sidebar } from '../fixtures/selectors';

async function install(baseURL: string, pluginId: string): Promise<void> {
  const response = await fetch(`${baseURL}/api/panels/install`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'install', pluginId }),
  });
  expect(response.ok).toBe(true);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const payload = (await (await fetch(`${baseURL}/api/panels`)).json()) as {
      panels?: Array<{ pluginId?: string }>;
    };
    if (payload.panels?.some((panel) => panel.pluginId === pluginId)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the panel registry never listed "${pluginId}"`);
}

const PANELS = [
  { id: 'stats', button: 'Resources — Stats' },
  { id: 'github-actions', button: 'Runs — Actions' },
  { id: 'kanban', button: 'Kanban — Kanban' },
  { id: 'command-runner', button: 'Commands — Runner' },
  { id: 'git-forge', button: 'Issues & requests — Forge' },
  { id: 'session-info', button: 'Session Info — Session Info' },
] as const;

test.describe('plugin host chrome', () => {
  test('every bundled panel renders the same title row and no native controls', async ({ harness, page }) => {
    const server = await harness('mock');
    for (const panel of PANELS) await install(server.baseURL, panel.id);

    await openApp(page, server.baseURL);
    const firstSession = sidebar(page).items.first();
    await expect(firstSession).toBeVisible({ timeout: 30_000 });
    await firstSession.click();

    for (const panel of PANELS) {
      await page.getByRole('button', { name: panel.button }).click();
      const surface = page.locator(`[data-plugin-chrome] [data-plugin-surface="${panel.id}"]`);
      await expect(surface).toBeVisible({ timeout: 20_000 });

      const metrics = await page.locator('[data-plugin-chrome]').evaluate((chrome) => {
        const header = chrome.querySelector('header');
        const row = header?.firstElementChild;
        const title = row
          ? [...row.querySelectorAll('span')].find((node) => getComputedStyle(node).textTransform === 'uppercase')
          : null;
        const body = chrome.querySelector('[data-plugin-surface]');
        return {
          headers: chrome.querySelectorAll('header').length,
          pluginHeaders: body?.querySelectorAll('header').length ?? 0,
          rowHeight: row?.getBoundingClientRect().height ?? 0,
          fontSize: title ? getComputedStyle(title).fontSize : '',
          transform: title ? getComputedStyle(title).textTransform : '',
          selects: body?.querySelectorAll('select').length ?? 0,
          rawCheckboxes: body?.querySelectorAll('input[type="checkbox"]:not(.kabmo-checkbox)').length ?? 0,
        };
      });

      expect(metrics.headers).toBe(1);
      expect(metrics.pluginHeaders).toBe(0);
      expect(metrics.rowHeight).toBe(40);
      expect(metrics.fontSize).toBe('12px');
      expect(metrics.transform).toBe('uppercase');
      expect(metrics.selects).toBe(0);
      expect(metrics.rawCheckboxes).toBe(0);
    }
  });
});
