/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The stylesheet URL the panel registry publishes.
 *
 * A plugin Kabmo builds gets `dist/plugin.css` even when its manifest names no
 * stylesheet. The scan used to read only `manifest.css`, so that plugin's panel
 * loaded no CSS at all — the compiled utilities existed on disk and reached no
 * surface. These tests pin both halves: the generated file is advertised, and a
 * plugin with no stylesheet is not given a URL that 404s.
 */

import { afterEach, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { discoverPanelPlugins, getMarketplacePluginsDir, invalidatePanelScan } from '@/server/lib/panels/registry.server';
import { isolateDb, releaseDb } from '@/test-support/isolated-db';

setDefaultTimeout(30_000);

let root = '';

const MANIFEST = { id: 'demo', name: 'Demo', version: '1.0.0', app: 'dist/app.js' };

function writePlugin(): string {
  const dir = join(getMarketplacePluginsDir(), 'demo');
  fs.mkdirSync(join(dir, 'dist'), { recursive: true });
  fs.writeFileSync(join(dir, 'kabmo.json'), JSON.stringify(MANIFEST));
  fs.writeFileSync(join(dir, 'dist', 'app.js'), 'export default {};');
  return dir;
}

beforeEach(async () => {
  root = fs.mkdtempSync(join(tmpdir(), 'kabmo-registry-css-'));
  process.env.KABMO_MARKETPLACE_DIR = root;
  await isolateDb();
  invalidatePanelScan();
});

afterEach(async () => {
  delete process.env.KABMO_MARKETPLACE_DIR;
  await releaseDb();
  invalidatePanelScan();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('the registry stylesheet URL', () => {
  test('publishes the generated sheet, even when the manifest names none', async () => {
    const dir = writePlugin();
    fs.writeFileSync(join(dir, 'dist', 'plugin.css'), '.x {}');
    invalidatePanelScan();

    const { panels } = await discoverPanelPlugins();
    expect(panels[0].cssUrl).toContain('/api/panels/css/demo.css');
  });

  test('omits cssUrl when no stylesheet was built', async () => {
    writePlugin();
    invalidatePanelScan();

    const { panels } = await discoverPanelPlugins();
    expect(panels[0]).not.toHaveProperty('cssUrl');
  });
});
