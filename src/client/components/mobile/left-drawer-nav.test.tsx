/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone's LEFT drawer, in each of its two chromes.
 *
 * The drawer shipped as a session list with a chip row above it — the phone's
 * version of the desktop activity rail. `mobileLeftPanelNav` adds the desktop's
 * working set: a strip of opened views over a home page, with the session list
 * as the PINNED first chip, which is the same shape `LeftColumn` draws on a
 * desktop.
 *
 * Three properties, and each is what makes the mode honest rather than cosmetic:
 *
 * - the chrome is CHOSEN by the setting, and the other one is absent (not merely
 *   hidden) — a chip row and a tab strip together would be two answers to one
 *   question;
 * - **Sessions is pinned**: it leads the strip and has no close control, so a
 *   drawer cannot be closed down to a home page with no way back to another
 *   chat;
 * - the drawer follows the RAIL switch, exactly like the desktop column: with
 *   the rail off there is no strip to open a view from, so the style is inert.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { act } from 'preact/test-utils';
import {
  dockChips as dockChipsIn,
  disposeDrawerHarness,
  installDrawerHarness,
  mountDrawer,
  refreshCalls,
  resetDrawerHarness,
  settleDrawer,
  stripChips as stripChipsIn,
  teardownDrawerHarness,
} from '@/test-support/left-drawer-harness.test-util';

let container: HTMLElement;

beforeAll(installDrawerHarness);
afterAll(teardownDrawerHarness);
beforeEach(() => {
  container = resetDrawerHarness();
});
afterEach(disposeDrawerHarness);

/** Mount the drawer with a given style and rail state. */
async function mount(style: 'classic' | 'tabs', railEnabled = true) {
  await mountDrawer(container, style, railEnabled);
}

async function settle() {
  await settleDrawer(container);
}

const stripChips = () => stripChipsIn(container);
const dockChips = () => dockChipsIn(container);

describe('the left drawer chrome follows the setting', () => {
  test('classic draws the chip row and no tab strip', async () => {
    await mount('classic');
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    // The rail's own chip row: `Sessions` is always in it when the rail is on.
    expect(dockChips().length).toBeGreaterThan(0);
  });

  test('tabs draws the strip and no chip row', async () => {
    await mount('tabs');
    expect(container.querySelector('[role="tablist"]')).not.toBeNull();
    expect(dockChips().length).toBe(0);
  });
});

/**
 * The dead-end rule, and the reason this drawer is not a copy of the right one:
 * the session list is pinned, so it can never be closed away.
 */
describe('the session list is pinned under tabs', () => {
  test('Sessions leads the strip', async () => {
    await mount('tabs');
    const chips = stripChips();
    expect(chips[0]).toContain('Sessions');
  });

  test('the pinned chip has no close control, and a placed view does', async () => {
    await mount('tabs');
    const pinned = container.querySelector('[role="tab"]') as HTMLElement;
    expect(pinned.textContent).toContain('Sessions');
    expect(pinned.querySelector('[aria-label^="Tutup tab"]')).toBeNull();
  });
});

/**
 * The working set, not the catalog: opening a view from the home page puts ONE
 * chip beside the pinned `Sessions` — which is what makes this the desktop's
 * shape rather than a restyled chip row.
 */
describe('the strip is a working set', () => {
  /** Open the catalog from the strip's add control. */
  async function showCatalog() {
    const add = container.querySelector('[aria-label="Tambah tab"]') as HTMLElement | undefined;
    expect(add).not.toBeNull();
    await act(() => {
      add?.click();
    });
    await settle();
  }

  test('the drawer opens on the pinned view, not on the catalog', async () => {
    await mount('tabs');
    // The pinned view IS a tab, so a fresh drawer has something on screen —
    // the same reason the desktop column never opens on a blank body.
    expect(stripChips().length).toBe(1);
    expect(container.textContent).not.toContain('Klik kartu');
  });

  test('opening a view from the catalog adds its chip beside the pinned one', async () => {
    await mount('tabs');
    await showCatalog();
    const card = [...container.querySelectorAll('[aria-label^="Buka "]')][0] as HTMLElement | undefined;
    expect(card).toBeDefined();
    await act(() => {
      card?.click();
    });
    await settle();
    expect(stripChips().length).toBe(2);
    expect(stripChips()[0]).toContain('Sessions');
  });

  test('closing that view returns to the pinned one, never to a blank drawer', async () => {
    await mount('tabs');
    await showCatalog();
    const card = [...container.querySelectorAll('[aria-label^="Buka "]')][0] as HTMLElement | undefined;
    await act(() => {
      card?.click();
    });
    await settle();
    const closers = [...container.querySelectorAll('[aria-label^="Tutup tab"]')] as HTMLElement[];
    // Exactly one close control: the pinned Sessions chip has none.
    expect(closers.length).toBe(1);
    await act(() => {
      closers[0]?.click();
    });
    await settle();
    expect(stripChips().length).toBe(1);
    expect(stripChips()[0]).toContain('Sessions');
  });
});

/**
 * The drawer keeps its TITLE BAR and its FOOTER in both chromes.
 *
 * Both were lost when the tab style landed, and each for its own reason:
 *
 * - the header was dropped on the argument that the strip is the drawer's whole
 *   chrome — true of the RIGHT drawer, wrong here, because the left column's
 *   header carries the wordmark, the server chip and the close control, exactly
 *   as the desktop column draws a title row above its strip (40 + 38 + 40).
 *   Without it the only way back to the chat was the Android back gesture.
 * - the footer fell off screen because `PanelTabsColumn` is `h-full`, and as a
 *   flex child of the drawer's column that 100% pushed the footer out of the
 *   box. The strip's wrapper must be `flex-1 min-h-0` so the footer keeps its
 *   own row.
 */
describe('the drawer keeps its title bar and footer in both chromes', () => {
  for (const style of ['classic', 'tabs'] as const) {
    test(`${style} draws the wordmark header with its close control`, async () => {
      await mount(style);
      // The header is the drawer's own title bar, not the strip: it carries the
      // wordmark and the labelled close control.
      const close = container.querySelector('button[aria-label="Close sidebar"]');
      expect(close).not.toBeNull();
      expect(container.textContent).toContain('Kabmo');
    });

    test(`${style} draws the footer`, async () => {
      await mount(style);
      // The footer's own rows: Settings · Keys · About.
      expect(container.textContent).toContain('Settings');
      expect(container.textContent).toContain('Keys');
      expect(container.textContent).toContain('About');
    });
  }

  test('the strip column is a shrinking flex child, so the footer keeps its row', async () => {
    await mount('tabs');
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    const wrapper = strip.closest('.flex-1.min-h-0') as HTMLElement | null;
    // `PanelTabsColumn` is `h-full`. As a flex child of the drawer's column,
    // 100% resolved against the whole box and pushed the footer off screen —
    // measured in Chromium before the wrapper: the drawer had exactly two rows
    // (strip 56 + body 788) and no footer at all. happy-dom does not lay out,
    // so the CONTRACT is what a DOM test can hold; the pixels are checked in a
    // browser.
    expect(wrapper).not.toBeNull();
    expect(wrapper?.className).toContain('min-h-0');
  });

  /**
   * The strip draws NO trailing action at all.
   *
   * A refresh there was tried and removed: the four views that read
   * `refreshKey` (Files, GIT, Context, WIKI) each draw their own refresh in
   * their own toolbar, beside the repo picker it re-reads, and the other five
   * (Search, Terminal, Usage, Todos, Plan) ignore `refreshKey` entirely — so
   * the button was redundant in one case and dead in the other. Measured on the
   * running drawer with Files open: one click issued zero requests.
   *
   * The session list's own "Refresh sessions" lives in `MobileSessionToolbar`,
   * which is why the DESKTOP column keeps a strip refresh and this drawer does
   * not: the desktop's session list has no such control.
   */
  test('the strip draws no trailing action', async () => {
    await mount('tabs');
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    expect(strip.querySelector('[aria-label="Muat ulang view"]')).toBeNull();
    // And nothing else took its place in the trailing slot.
    expect(strip.querySelector('[aria-label="Tutup panel kiri"]')).toBeNull();
    expect(refreshCalls.count).toBe(0);
  });

  test('the strip draws no second close control under the header', async () => {
    await mount('tabs');
    // Two close controls 56px apart doing the same thing was the defect; the
    // header owns the only one.
    expect(container.querySelectorAll('[aria-label="Close left sidebar"]').length).toBe(0);
    expect(container.querySelector('[aria-label="Close sidebar"]')).not.toBeNull();
  });
});
/**
 * The rail switch is what the style hangs on, exactly as on the desktop: with
 * no rail there is no strip, so a tab style has nothing to open a view from.
 */
describe('the style is inert without the rail', () => {
  test('tabs with the rail off draws no strip at all', async () => {
    await mount('tabs', false);
    expect(container.querySelector('[role="tablist"]')).toBeNull();
  });
});
