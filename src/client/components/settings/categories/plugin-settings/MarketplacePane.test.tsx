/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The marketplace catalog, as the cards a reader installs from.
 *
 * The reported shape was a flat text list with a bare bordered Install button:
 * a marketplace full of plugins read like a settings table, and it drew no mark
 * at all — the one surface where the icon colour mode had nothing to paint. The
 * first case therefore guards the MARK (the card must go through `PluginMark`,
 * which is what carries the plugin's hue in colour mode), and the second guards
 * that the action still names the spec and the scope exactly as before.
 *
 * Rendered with `h()` against happy-dom, following the panel suites.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { PluginMarketplacePane } from '@/client/components/settings/categories/plugin-settings/MarketplacePane';
import type { PluginCatalogItem, PluginItem, PluginMarketplaceItem } from '@/shared/types';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';

let container: HTMLElement;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
});

afterAll(() => {
  restoreDomGlobals();
});

const MARKETPLACE: PluginMarketplaceItem = {
  name: 'acme-marketplace',
  sourceType: 'github',
  sourceUri: 'acme/plugins',
  addedAt: '2026-01-01',
  updatedAt: '2026-01-02',
  pluginCount: 2,
};

const CATALOG: PluginCatalogItem[] = [
  {
    name: 'demo-tools',
    marketplace: 'acme-marketplace',
    description: 'A demo plugin with a manifest.',
    category: 'development',
    version: '1.2.0',
    installed: false,
  },
  {
    name: 'code-review',
    marketplace: 'acme-marketplace',
    description: 'Automated review.',
    installed: true,
  },
];

/** The installed list is what marks a catalog entry installed, by `name@marketplace`. */
const INSTALLED: PluginItem[] = [
  {
    id: 'code-review@acme-marketplace',
    name: 'code-review',
    packageName: '@local/code-review',
    version: '1.0.0',
    kind: 'marketplace',
    scope: 'user',
    enabled: true,
    description: '',
    enabledFeatures: null,
    features: [],
    settings: [],
  },
];

function mount(run: (label: string, body: Record<string, unknown>) => Promise<boolean>) {
  if (container) render(null, container);
  container = document.createElement('div');
  document.body.append(container);
  act(() =>
    render(
      h(PluginMarketplacePane, {
        marketplaces: [MARKETPLACE],
        catalog: CATALOG,
        plugins: INSTALLED,
        busy: null,
        error: null,
        onClearError: () => {},
        workspace: null,
        run,
      }),
      container,
    ),
  );
  return container;
}

describe('the marketplace catalog', () => {
  test('draws each offer as a card with the plugin mark and its facts', () => {
    const el = mount(async () => true);
    // The mark is the colour-mode hook: no `[data-plugin-mark]` means the card
    // cannot take the plugin's hue in the colour mode.
    expect(el.querySelectorAll('[data-plugin-mark]')).toHaveLength(CATALOG.length);
    expect(el.textContent).toContain('demo-tools');
    expect(el.textContent).toContain('v1.2.0');
    expect(el.textContent).toContain('development');
    expect(el.textContent).toContain('A demo plugin with a manifest.');
  });

  test('offers Install only for an entry that is not installed', () => {
    const el = mount(async () => true);
    const buttons = Array.from(el.querySelectorAll('button'));
    expect(buttons.some((button) => button.getAttribute('aria-label') === 'Install demo-tools from acme-marketplace')).toBe(
      true,
    );
    expect(
      buttons.some((button) => button.getAttribute('aria-label') === 'Install code-review from acme-marketplace'),
    ).toBe(false);
    expect(el.textContent).toContain('installed');
  });

  test('installs by spec into the user scope when no workspace is given', async () => {
    const calls: Array<{ label: string; body: Record<string, unknown> }> = [];
    const el = mount(async (label, body) => {
      calls.push({ label, body });
      return true;
    });
    const install = Array.from(el.querySelectorAll('button')).find(
      (button) => button.getAttribute('aria-label') === 'Install demo-tools from acme-marketplace',
    ) as HTMLButtonElement;
    act(() => install.click());
    await Promise.resolve();
    expect(calls).toEqual([
      { label: 'Installing demo-tools@acme-marketplace', body: { type: 'install', spec: 'demo-tools@acme-marketplace', scope: 'user' } },
    ]);
  });
});
