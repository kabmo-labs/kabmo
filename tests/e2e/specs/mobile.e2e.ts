/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone layout at a real phone viewport.
 *
 * `App` picks the mobile tree from a narrow viewport, a coarse pointer or a
 * mobile UA — and that decision is made once per load and can be overridden by
 * hand, which is exactly the kind of logic a unit test can call but cannot
 * prove renders. The bugs this class of spec catches are layout ones: a control
 * that only exists on the desktop tree, a drawer that opens behind the content,
 * a composer that cannot send without a hardware Enter key.
 *
 * Run under the `mobile-chromium` project (Pixel 7), so the viewport and the
 * `(pointer: coarse)` media query are the device's, not a resized desktop.
 */

import { test, expect, openApp } from '../fixtures/app';
import { seedWorkspace } from '../fixtures/seed';
import { seedRepoWorkspace } from '../fixtures/repo-workspace';
import { TESTID } from '../fixtures/selectors';
import { expectIndicatorSurvivesLongPhrase } from '../fixtures/indicator';

test.describe('mobile layout', () => {
  test('renders the mobile tree with its header controls', async ({ app }) => {
    // The header's own controls are the marker that the MOBILE tree mounted —
    // "Open Sessions" and "Open Right Panel" do not exist on the desktop tree.
    await expect(app.getByRole('button', { name: 'Open Sessions' })).toBeVisible();
    await expect(app.getByRole('button', { name: 'Open Right Panel' })).toBeVisible();
    await expect(app.getByRole('button', { name: 'Context usage' })).toBeVisible();
    // Pixel 7 is 412px, past the 400px fold threshold for an open instance, so
    // the row holds every control and there is no `⋯`. The narrow case is its
    // own spec below.
    await expect(app.getByRole('button', { name: 'Reload page' })).toBeVisible();
  });

  test('keeps reload one click away behind the ⋯ menu on a narrow phone', async ({ app }) => {
    // 360px is below the fold threshold, so the two rare controls move into the
    // menu rather than truncating the session title to pay for them.
    await app.setViewportSize({ width: 360, height: 800 });
    const trigger = app.getByRole('button', { name: 'More actions' });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.click();

    const menu = app.getByRole('menu');
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Reload page' })).toBeVisible();

    // Escape closes it, so a menu opened by accident is not a trap.
    await app.keyboard.press('Escape');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  /**
   * A phone wide enough for the row draws EVERY control, and no menu.
   *
   * The fold is a width, not a device class: `MOBILE_FULL_ROW_PX` is the
   * narrowest header that still fits the whole cluster beside a full-width
   * session picker, and past it there is nothing to gain by hiding a control.
   * A layout that folded unconditionally would pass every narrow spec and still
   * be wrong here — which is why this case exists.
   */
  test('a wide phone draws the full row instead of the ⋯ menu', async ({ app }) => {
    await app.setViewportSize({ width: 560, height: 900 });
    // Let the media query settle; `useViewportAtLeast` subscribes to it.
    await expect(app.getByRole('button', { name: 'Reload page' })).toBeVisible();

    await expect(app.getByRole('button', { name: 'Context usage' })).toBeVisible();
    await expect(app.getByRole('button', { name: 'Open Right Panel' })).toBeVisible();
    await expect(app.getByRole('button', { name: 'More actions' })).toHaveCount(0);
  });

  /**
   * The session picker must never reach the control cluster.
   *
   * The header's left group was `min-w-0` but not `flex-1`, so it kept its
   * max-content width: the picker's `<button>` carried `max-w-[150px]` and
   * stayed at 150px while its wrapper shrank, spilling the title over the
   * controls — measured at 320px the picker's right edge and the first
   * control's left edge were the SAME pixel, and at 375/360 the title's box
   * covered it by 15/30px. A class list cannot prove that; only a browser
   * resolving the flex layout can.
   *
   * The cluster's FIRST control is measured rather than reload specifically:
   * reload has since moved into the `⋯` menu, and a spec pinned to it would
   * pass by finding nothing. The first control is whatever the layout puts
   * there (context on the phone), which is the edge the title can collide with.
   *
   * The worst case is forced here (a long title written into the picker), since
   * the mock's own titles are short enough to hide the overlap.
   */
  test('the session title never reaches the control cluster', async ({ app }) => {
    await app.setViewportSize({ width: 320, height: 800 });

    const geometry = () =>
      app.evaluate(() => {
        const header = document.querySelector('header')!;
        const picker = header.querySelector('[data-testid="session-picker"] button') as HTMLElement | null;
        const controls = header.querySelector(':scope > div:nth-child(2)') as HTMLElement | null;
        const label = picker?.querySelector('span') ?? null;
        if (!picker || !controls || !label) return null;
        const pickerBox = picker.getBoundingClientRect();
        return {
          gap: Math.round(controls.getBoundingClientRect().left - pickerBox.right),
          titleClipped: label.scrollWidth > label.clientWidth,
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
        };
      });

    const short = await geometry();
    expect(short).not.toBeNull();
    expect(short!.gap).toBeGreaterThanOrEqual(4);
    expect(short!.documentWidth).toBe(short!.viewportWidth);

    await app.evaluate(() => {
      const picker = document.querySelector('[data-testid="session-picker"] button')!;
      picker.querySelector('span')!.textContent =
        'Fix flaky park tests for the payments service integration suite';
    });

    const long = await geometry();
    expect(long!.gap).toBeGreaterThanOrEqual(4);
    // The title gives up the width instead of pushing the controls: it ends in
    // an ellipsis and the header still fits the viewport.
    expect(long!.titleClipped).toBe(true);
    expect(long!.documentWidth).toBe(long!.viewportWidth);
  });

  /**
   * With a password set, the wordmark STAYS and the title still works.
   *
   * The cluster was 140px wide with the lock standing in the row (reload,
   * context, sign out, panel), which left the title 89px at 390 and 19px at
   * 320 — one letter and an ellipsis. Hiding the wordmark was tried and
   * rejected: the brand belongs in the header at every width.
   *
   * What paid for it is the cluster instead. Reload and sign-out moved into the
   * `⋯` menu, so the phone's row is context + panel + `⋯` (104px) whether or
   * not a password is set. The spec asserts the wordmark is VISIBLE at 320 and
   * 360, that the sign-out control is reachable through the menu rather than
   * the row, and that the title keeps a usable width at the narrow end.
   */
  test.describe('with a UI password', () => {
    test.use({ serverEnv: { KABMO_UI_PASSWORD: 'e2e-password' } });

    test('keeps the wordmark and the title beside the lock', async ({ harness, page }) => {
      const server = await harness('mock');
      await openApp(page, server.baseURL);
      // The login screen is the app shell at the served URL; the session is
      // obtained in-page so the cookie belongs to this browser context.
      await page.evaluate(async () => {
        await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ password: 'e2e-password', remember: false }),
        });
      });
      await page.goto(server.baseURL, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('button', { name: 'More actions' })).toBeVisible();

      // Sign-out is a menu row now — present, but not standing in the row.
      await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
      await page.getByRole('button', { name: 'More actions' }).click();
      await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeVisible();
      await page.keyboard.press('Escape');

      const measure = () =>
        page.evaluate(() => {
          const header = document.querySelector('header')!;
          const picker = header.querySelector('[data-testid="session-picker"] button') as HTMLElement;
          const label = picker.querySelector('span') as HTMLElement;
          const controls = header.querySelector(':scope > div:nth-child(2)') as HTMLElement;
          // The wordmark is the span carrying the brand's own `ab` run.
          const brand = header.querySelector('.bg-clip-text') as HTMLElement | null;
          return {
            brandWidth: brand ? Math.round(brand.getBoundingClientRect().width) : 0,
            titleWidth: Math.round(label.getBoundingClientRect().width),
            gap: Math.round(controls.getBoundingClientRect().left - picker.getBoundingClientRect().right),
            documentWidth: document.documentElement.scrollWidth,
          };
        });

      await page.setViewportSize({ width: 360, height: 800 });
      const narrow = await measure();
      // The brand is drawn, not dropped — that is the whole point of the menu.
      expect(narrow.brandWidth).toBeGreaterThan(10);
      expect(narrow.gap).toBeGreaterThanOrEqual(4);
      // Measured 74px here: the same width the header gave the title before a
      // password was ever set, because the lock no longer costs a slot.
      expect(narrow.titleWidth).toBeGreaterThanOrEqual(70);
      expect(narrow.documentWidth).toBe(360);

      await page.setViewportSize({ width: 320, height: 800 });
      const narrowest = await measure();
      expect(narrowest.brandWidth).toBeGreaterThan(10);
      expect(narrowest.gap).toBeGreaterThanOrEqual(4);
      expect(narrowest.titleWidth).toBeGreaterThanOrEqual(50);
      expect(narrowest.documentWidth).toBe(320);

      // Past `MOBILE_FULL_ROW_PX.withSignOut` the lock comes back into the row:
      // a password is not a reason to keep a control in a menu at a width that
      // holds it.
      await page.setViewportSize({ width: 560, height: 800 });
      await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Reload page' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'More actions' })).toHaveCount(0);
      expect((await measure()).brandWidth).toBeGreaterThan(10);
    });
  });

  test('opens the sessions drawer', async ({ app }) => {
    await app.getByRole('button', { name: 'Open Sessions' }).click();
    // The drawer is the sidebar at phone width; the seeded demo folders are its
    // content, so their presence is the drawer being open and populated.
    await expect(app.getByRole('button', { name: /new session/i }).first()).toBeVisible();
  });

  /**
   * The Archive toggle is a standalone control, not a row inside the sort menu.
   *
   * It used to live in that dropdown under a "Filter" heading, which made a
   * view filter read as a sort mode and hid it one tap deeper than the control
   * that reorders the list. A unit test can assert the markup; only this layer
   * proves the button is on the phone's screen at all — the desktop toolbar has
   * an Archive glyph of its own, so a mobile tree that never rendered the
   * button would still pass a source-level check.
   */
  test('the archive toggle is its own control, not a sort-menu row', async ({ app }) => {
    await app.getByRole('button', { name: 'Open Sessions' }).click();

    const archive = app.getByRole('button', { name: 'Show archived sessions' });
    await expect(archive).toBeVisible();
    await expect(archive).toHaveAttribute('aria-pressed', 'false');

    // The sort menu carries the four sort options and nothing else.
    const sortTrigger = app.getByRole('button', { name: 'Sort workspaces' });
    await sortTrigger.click();
    const menu = app.locator('button[aria-label="Sort workspaces"] + div');
    await expect(menu.getByText('Sort Workspaces')).toBeVisible();
    await expect(menu.getByText('Show Archived')).toHaveCount(0);

    // Pick A-Z (the only sort the trigger does NOT highlight) so the baseline
    // is unambiguous, then compare the trigger's classes across the archive
    // click. They used to share one condition, so turning the filter on lit up
    // the sort button; with A-Z in force, any lighting is the archive's doing.
    await menu.getByText('A-Z', { exact: true }).click();
    await expect(menu).toHaveCount(0);
    const before = (await sortTrigger.getAttribute('class')) ?? '';
    expect(before).not.toContain('bg-ink/10');

    await archive.click();
    await expect(app.getByRole('button', { name: 'Hide archived sessions' })).toHaveAttribute('aria-pressed', 'true');
    expect((await sortTrigger.getAttribute('class')) ?? '').toBe(before);
  });

  test('a new chat shows its row in the drawer before it has a transcript', async ({ app }) => {
    // The phone never asked the controller for the pending placeholder, so a
    // brand-new chat had NO row in the drawer until omp's transcript scan
    // landed — the row appeared "after a while" with nothing explaining the gap.
    // Driven by a WORKSPACE's own `+`: the drawer's primary New Session opens
    // the empty workspace (clean URL), which by definition has no row yet.
    await app.getByRole('button', { name: 'Open Sessions' }).click();

    await app.getByRole('button', { name: /^new session in /i }).first().click();
    const pendingId = new URL(app.url()).searchParams.get('sessionId') ?? '';
    expect(pendingId.startsWith('new-')).toBe(true);

    // The drawer closes on the click so the user lands on the chat; reopening it
    // is what a phone does to look at the list.
    await app.getByRole('button', { name: 'Open Sessions' }).click();
    await expect(
      app.locator(`[data-testid="session-item"][data-session-id="${pendingId}"]`),
    ).toBeVisible();
  });

  test('sends a prompt from the phone composer', async ({ harness, page }) => {
    const server = await harness('real');
    const workspace = await seedWorkspace(server, 'e2e-mobile');

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.getByText('e2e-mobile').first()).toBeVisible();

    const input = page.locator(`[data-testid="${TESTID.composerInput}"]`);
    await expect(input).toBeVisible();
    await input.fill('hello from the phone');
    // The phone variant makes a bare Enter insert a newline (no Shift key on a
    // soft keyboard), so the send control is the affordance a phone has.
    await page.getByRole('button', { name: /send message/i }).first().click();

    await expect(page.getByText('Response to: hello from the phone').first()).toBeVisible({ timeout: 30_000 });
    workspace.dispose();
  });

  /**
   * While a run is in flight the phone swaps Send and Stop: Stop takes the
   * bottom-right corner of the toolbar and Send moves to the draft row's right
   * slot. Only a browser resolving flex layout can prove the corner, so this
   * measures both controls against the composer card.
   */
  test('swaps Stop into the bottom-right corner and Send beside the draft while a run is in flight', async ({ harness, page }) => {
    const server = await harness('real');
    const workspace = await seedWorkspace(server, 'e2e-mobile-swap');

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.getByText('e2e-mobile-swap').first()).toBeVisible();

    const input = page.locator(`[data-testid="${TESTID.composerInput}"]`);
    await expect(input).toBeVisible();
    await input.fill('delay:2000 swap check');
    await page.getByRole('button', { name: /send message/i }).first().click();

    const stop = page.getByRole('button', { name: /stop generation/i });
    const queue = page.getByRole('button', { name: /queue follow-up message/i });
    await expect(stop).toBeVisible();
    await expect(queue).toBeVisible();

    const card = page.locator('[data-composer-variant="mobile"]');
    const [cardBox, stopBox, queueBox] = await Promise.all([
      card.boundingBox(),
      stop.boundingBox(),
      queue.boundingBox(),
    ]);
    expect(cardBox && stopBox && queueBox).toBeTruthy();
    // Stop owns the card's bottom-right corner.
    expect(stopBox!.x + stopBox!.width).toBeGreaterThan(cardBox!.x + cardBox!.width - 24);
    expect(stopBox!.y + stopBox!.height).toBeGreaterThan(cardBox!.y + cardBox!.height - 56);
    // Send moved up to the draft row, right-aligned above Stop.
    expect(queueBox!.y + queueBox!.height).toBeLessThanOrEqual(stopBox!.y);
    expect(Math.abs(queueBox!.x - stopBox!.x)).toBeLessThan(2);

    // Once the turn settles, Send returns to the corner and Stop disappears.
    await expect(page.getByText('Response to: delay:2000 swap check').first()).toBeVisible({ timeout: 30_000 });
    await expect(stop).toHaveCount(0);
    const idleSend = await page.getByRole('button', { name: /send message/i }).first().boundingBox();
    expect(idleSend!.x + idleSend!.width).toBeGreaterThan(cardBox!.x + cardBox!.width - 24);
    workspace.dispose();
  });

  /**
   * The phone is where the reported break was worst: a 412px viewport leaves
   * the docked indicator a little over 380px, so a real `bash` command is many
   * times the row. The verb must give up its width — ending in an ellipsis —
   * and the provider, the model and the loading dots must all stay on screen.
   * Measured in the browser because a class list proves nothing about which
   * member flexbox actually shrank.
   */
  test('keeps the provider, model and dots when the activity phrase is long', async ({ harness, page }) => {
    const server = await harness('real');
    const workspace = await seedWorkspace(server, 'e2e-mobile-indicator');

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.getByText('e2e-mobile-indicator').first()).toBeVisible();

    const input = page.locator(`[data-testid="${TESTID.composerInput}"]`);
    await expect(input).toBeVisible();

    // Warm the session: the first prompt spawns the child, and the spawn path
    // republishes the session topic whose snapshot resets the phrase (see the
    // helper's note). A warm session keeps the tool's own phrase.
    await input.fill('warm up');
    await page.getByRole('button', { name: /send message/i }).first().click();
    await expect(page.getByText('Response to: warm up').first()).toBeVisible({ timeout: 30_000 });

    const command = 'rg -n --hidden --glob "!node_modules" "someVeryLongPatternThatKeepsGoing" src/client/components/workspace';
    await input.fill(`tool:bash cmd:${command} then answer`);
    await page.getByRole('button', { name: /send message/i }).first().click();

    await expectIndicatorSurvivesLongPhrase(page, command);

    workspace.dispose();
  });

  /**
   * The phone boots the plugin system, which it did not.
   *
   * `PluginBootstrap` was mounted only by the desktop layout, so on a phone
   * `usePanelInfo()` answered the kit's module default (`sessionId: null`,
   * `workspacePath: null`) and no content script ever mounted — while plugin
   * PANELS still rendered, because the panel catalog loads bundles on its own.
   * A plugin therefore half worked with nothing on screen to explain it.
   *
   * The proof is a stylesheet `<link>`: `usePluginStylesheets` is called from
   * `PluginBootstrap` and nowhere else, and it loads a plugin's CSS only while
   * that plugin has a live content-script generation — so one `<link>` asserts
   * the bootstrap mounted, the content script mounted and the stylesheet was
   * reconciled. `session-info` is the fixture because it is the one bundled
   * plugin declaring BOTH a `contentScript` and a `css`.
   *
   * The mobile tree's own controls are asserted first: they do not exist on the
   * desktop tree, so a pass cannot be the desktop layout rendering.
   */
  test('boots the plugin system — context, content script and stylesheet', async ({ harness, page }) => {
    const server = await harness('real');

    // Through the real route, the same call the Plugins Kabmo pane makes. A
    // hand-copied directory would skip the build the route performs (measured:
    // 29ms for this plugin).
    const installed = await fetch(`${server.baseURL}/api/panels/install`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'install', pluginId: 'session-info' }),
    });
    expect(installed.ok).toBe(true);

    await openApp(page, server.baseURL);

    await expect(page.getByRole('button', { name: 'Open Sessions' })).toBeVisible();
    await expect(page.locator('link[data-plugin-stylesheet="session-info"]')).toHaveCount(1);
    // The surface the content script mounted into — what the plugin's own CSS
    // is scoped to. Scoped to the `<body>` child the host appends, because a
    // surface is no longer unique to the content script: `headerPanel` entries
    // render on the phone too (`f8c3f080`), and each trigger is wrapped in a
    // `PluginIdProvider` so the plugin's CSS can reach it. A bare count would
    // pass on the navbar trigger alone with no content script mounted at all —
    // the very failure this spec exists to catch.
    const surfaces = page.locator('body > [data-plugin-surface="session-info"]');
    await expect(surfaces).toHaveCount(1);
    // What the script appends into that surface, which is the other half: the
    // root can exist with nothing in it if the mount threw.
    await expect(surfaces.getByText('session info active')).toBeVisible();
  });

  test('stretches the composer to the viewport and collapses on send', async ({ harness, page }) => {
    const server = await harness('real');
    const workspace = await seedWorkspace(server, 'e2e-mobile-stretch');

    // The GLASS style, persisted through the real settings route so the
    // composer boots drawing it: the stretched card covers the transcript, and
    // a docked-alpha surface under it makes the two layers merge. Which
    // `background-color` wins is a CASCADE answer, so only a browser can make
    // this assertion.
    const saved = await fetch(`${server.baseURL}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kabmo_settings: { composerStyle: 'glass' } }),
    });
    expect(saved.ok).toBe(true);

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.getByText('e2e-mobile-stretch').first()).toBeVisible();

    const card = () =>
      page.evaluate(() => {
        const input = document.querySelector('[data-testid="composer-input"]');
        if (!input) return null;
        const element = input.closest('div[class*="flex-col"]');
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        return {
          position: getComputedStyle(element).position,
          borderRadius: parseFloat(getComputedStyle(element).borderTopLeftRadius),
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          textareaHeight: Math.round(input.getBoundingClientRect().height),
          viewport: { width: window.innerWidth, height: window.innerHeight },
        };
      });

    const docked = await card();
    expect(docked).not.toBeNull();
    expect(docked!.position).toBe('relative');
    expect(docked!.height).toBeLessThan(docked!.viewport.height);
    // The docked glass capsule is rounded; a full-screen card's own corners are
    // off-screen, and a radius there would show the canvas through them.
    expect(docked!.borderRadius).toBeGreaterThan(0);

    /** The card's painted alpha, which is what decides how much transcript reads through. */
    const cardSurface = () =>
      page.evaluate(() => {
        const input = document.querySelector('[data-testid="composer-input"]');
        const element = input?.closest('[data-composer-style]');
        if (!element) return null;
        const background = getComputedStyle(element).backgroundColor;
        return {
          style: element.getAttribute('data-composer-style'),
          // `color(srgb … / 0.92)` in Chromium; an opaque colour has no slash.
          alpha: Number(background.match(/\/\s*([\d.]+)\s*\)/)?.[1] ?? 1),
        };
      });

    const dockedSurface = await cardSurface();
    expect(dockedSurface!.style).toBe('glass');
    // Docked, the glass stays translucent: the style is a choice, and this spec
    // must not lock it into an opaque card everywhere.
    expect(dockedSurface!.alpha).toBeLessThan(0.7);

    await page.getByRole('button', { name: /maximize composer/i }).click();
    await expect(page.getByRole('button', { name: /restore composer/i })).toHaveAttribute('aria-pressed', 'true');

    // The whole viewport, anchored at its origin. This is the assertion the
    // class list alone cannot make: `relative` in the base list outranks the
    // `fixed inset-0` that was added later, and the card stayed in the dock.
    const stretched = await card();
    expect(stretched!.position).toBe('fixed');
    expect(stretched!.x).toBe(0);
    expect(stretched!.y).toBe(0);
    expect(stretched!.width).toBe(stretched!.viewport.width);
    expect(stretched!.height).toBe(stretched!.viewport.height);
    // The phone's full-screen card is indexed by `[data-composer-variant="mobile"]`
    // — the desktop's in-place stretch must keep its radius.
    expect(stretched!.borderRadius).toBe(0);

    // The draft grows INTO the card. Its wrapper owns the card's leftover
    // height, and the row must stretch that member instead of aligning it to
    // its content — otherwise `h-full` resolves against an auto-height parent
    // and the box stays the docked 68px slot at the top of a full screen.
    expect(stretched!.textareaHeight).toBeGreaterThan(docked!.textareaHeight);
    expect(stretched!.textareaHeight).toBeGreaterThan(stretched!.viewport.height * 0.6);

    // Stretched over the transcript, the card is the writing surface: message
    // text must not read through the draft. The docked alpha above would let
    // it, which is the bug this pins. Polled because the card transitions its
    // colour (`transition-colors`), and the first frame is still the docked
    // paint.
    await expect
      .poll(async () => (await cardSurface())!.alpha)
      .toBeGreaterThanOrEqual(0.9);

    // Sending returns to the dock: the stretched composer covers the
    // transcript, so staying open would hide the answer being streamed.
    const input = page.locator(`[data-testid="${TESTID.composerInput}"]`);
    await input.fill('stretch and send');
    await page.getByRole('button', { name: /send message/i }).first().click();

    await expect(page.getByText('Response to: stretch and send').first()).toBeVisible({ timeout: 30_000 });
    const afterSend = await card();
    expect(afterSend!.position).toBe('relative');

    workspace.dispose();
  });

  /**
   * The docked phone composer grows with its draft to seven lines, then scrolls.
   *
   * The `max-h-40` this used to carry was a second, px ceiling under the
   * hook's own: on iOS the same textarea renders at 16px, where seven lines are
   * 206px and the class clipped the box at 160 — the growth stopped one and a
   * half lines early, silently. A browser is where that resolves to pixels.
   */
  test('grows the docked composer to seven lines and scrolls past them', async ({ harness, page }) => {
    const server = await harness('mock');
    const workspace = await seedWorkspace(server, 'e2e-mobile-grow');

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    const input = page.locator(`[data-testid="${TESTID.composerInput}"]`);
    await expect(input).toBeVisible();

    const box = () =>
      page.evaluate(() => {
        const el = document.querySelector('[data-testid="composer-input"]') as HTMLTextAreaElement | null;
        if (!el) return null;
        const style = getComputedStyle(el);
        const lineHeight = Number.parseFloat(style.lineHeight);
        const fontSize = Number.parseFloat(style.fontSize);
        return {
          height: Math.round(el.getBoundingClientRect().height),
          clientHeight: el.clientHeight,
          scrollHeight: el.scrollHeight,
          overflowY: style.overflowY,
          line: Number.isFinite(lineHeight) ? lineHeight : fontSize * 1.5,
          padding: (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0),
        };
      });

    const docked = (await box())!;
    const lines = (count: number) => Array.from({ length: count }, (_, i) => `line ${i + 1}`).join('\n');

    await input.fill(lines(3));
    await expect.poll(async () => (await box())!.height).toBeGreaterThan(docked.height);
    const three = (await box())!;
    const ceiling = Math.ceil(7 * three.line + three.padding);
    expect(three.height).toBeLessThan(ceiling);

    await input.fill(lines(40));
    await expect.poll(async () => (await box())!.overflowY).toBe('auto');
    const capped = (await box())!;
    expect(capped.height).toBeLessThanOrEqual(ceiling + 1);
    expect(capped.scrollHeight).toBeGreaterThan(capped.clientHeight);

    await input.fill('one line');
    await expect.poll(async () => (await box())!.height).toBe(docked.height);

    workspace.dispose();
  });

  /**
   * The drawer's left and right columns are ONE line each, and the transcript's
   * cards share the composer's frame.
   *
   * Every number here was wrong before and none of them is visible to a unit
   * test: the drawer's folder glyph sat at 28 while the New Session button above
   * it started at 12, the folder's disclosure chevron ended 6px inside the
   * toolbar's last control, and every framed transcript block carried `mx-3` on
   * top of the timeline's own `px-3` — 24px against the composer card's 12.
   * A browser is the only place a class resolves to a pixel.
   */
  test('aligns the drawer columns and the transcript cards with the composer', async ({ app }) => {
    await app.getByRole('button', { name: 'Open Sessions' }).click();
    await expect(app.getByRole('button', { name: /new session/i }).first()).toBeVisible();

    const edges = await app.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right) };
      };
      const newSession = Array.from(document.querySelectorAll('button'))
        .find((b) => (b.textContent ?? '').trim() === 'New Session');
      const toolbarRow = newSession?.parentElement;
      const toolbarKids = toolbarRow ? Array.from(toolbarRow.children) : [];
      const lastControl = toolbarKids.at(-1) as HTMLElement | undefined;
      const sortButton = toolbarKids
        .map((el) => (el.tagName === 'BUTTON' ? el : el.querySelector('button')))
        .find((b) => b?.getAttribute('aria-label') === 'Sort workspaces');

      // The folder GROUP, by its own testid — not `div.mb-4`, which is only the
      // EXPANDED group's class now (a closed folder takes a row-sized gap, see
      // `Item.tsx`), so a class lookup would silently find nothing there.
      const folderRow = document.querySelector('[data-testid="session-folder"]')?.firstElementChild;
      // The SLOT, not the glyph: the folder mark is a 15px SVG centred in a
      // 16px box, so its ink starts half a pixel inside the column the rows are
      // aligned to. Comparing ink to a button's box measures that rounding, not
      // the alignment.
      const folderSlot = folderRow?.querySelector('span.w-4');
      const folderChevron = folderRow ? Array.from(folderRow.querySelectorAll('svg')).at(-1) : null;
      // Its BOX, not its ink: the drawer's right column is a line of boxes, and
      // the 4px ink inset inside them is what keeps the glyph off the tinted
      // row's corner.
      const folderChevronBox = folderChevron?.parentElement;
      const sessionRow = document.querySelector('[data-testid="session-item"]');
      const sessionSlot = sessionRow?.querySelector('span.w-4');
      const sessionAction = sessionRow?.querySelector('[aria-label="Session actions"]');
      // The DRAWER's scroller — found by the rows it contains, not by being the
      // first match in the document (the timeline is a scroller too, and it is
      // hidden while the drawer is open).
      const scroller = (sessionRow?.closest('.scrollbar-overlay-container') ?? null) as HTMLElement | null;

      return {
        newSession: rect(newSession),
        lastControl: rect(lastControl),
        sortButton: rect(sortButton),
        folderSlot: rect(folderSlot),
        folderChevron: rect(folderChevron),
        folderChevronBox: rect(folderChevronBox),
        sessionRow: rect(sessionRow),
        sessionSlot: rect(sessionSlot),
        sessionAction: rect(sessionAction),
        // True when the row could not hold every control and moved the tail
        // into `⋯` — in that case `⋯` IS the last control, not `Sort`.
        hasOverflow: Boolean(lastControl?.querySelector('[aria-label="More sidebar actions"]')),
        // How much width the platform's scrollbar takes out of the drawer's
        // own scroller: 0 on an overlay-scrollbar platform, the bar's width on
        // a classic one. The right column's absolute x depends on it.
        gutter: scroller ? scroller.offsetWidth - scroller.clientWidth : 0,
      };
    });

    // Left column: the folder's leading slot starts where the New Session
    // button does, and a session row's own slot sits on that same x.
    expect(edges.newSession).not.toBeNull();
    expect(edges.folderSlot!.left).toBe(edges.newSession!.left);
    expect(edges.sessionSlot!.left).toBe(edges.newSession!.left);
    // …and the row's tinted block starts there too.
    expect(edges.sessionRow!.left).toBe(edges.newSession!.left);

    // Right column: the folder's disclosure box and a session row's own box end
    // on the row's trailing edge — one line of boxes down the drawer.
    expect(edges.folderChevronBox!.right).toBe(edges.sessionAction!.right);

    // Against the toolbar's last control, which is OUTSIDE the scroller: the
    // drawer compensates the scrollbar with a smaller right padding (`pr-2`), so
    // the two columns agree once the gutter is accounted for. A tolerance of one
    // gutter is the honest bound — the exact x is a property of the platform's
    // scrollbar, not of this layout.
    const drift = Math.abs(edges.folderChevronBox!.right - edges.lastControl!.right);
    expect(drift).toBeLessThanOrEqual(Math.max(4, edges.gutter));

    // The rule the request named: the disclosure glyph ends on the same column
    // as the sort control. At a width that fits the whole row, Sort IS the last
    // control; below it the tail moves into `⋯`, which becomes that column
    // instead — the drift assertion above is what covers that case.
    expect(edges.sortButton).not.toBeNull();
    if (!edges.hasOverflow) expect(edges.sortButton!.right).toBe(edges.lastControl!.right);
  });

  /**
   * A CLOSED folder is a row, so it takes a row's gap AND a row's height.
   *
   * The reported "folder session yang tertutup jaraknya terlalu jauh" had two
   * causes, and fixing only the first still left the list looking loose. (1)
   * The group gap (`mb-4`, 16px) separated folders whether or not they had rows
   * under them, so two closed folders sat 59px apart on a 390px phone — 39px of
   * blank ink between their names, twice the list's own row rhythm. (2) The
   * header itself was 43px tall (`py-2` 8px + its 27px action buttons) against
   * a session row's 33px, so a closed folder was 10px taller than the rows it
   * stands in for even at a row-sized gap.
   *
   * Measured here because both are layout: `happy-dom` resolves none, so a
   * mounted unit test can only read the classes back.
   */
  test('keeps a closed folder on the list row rhythm, not the group gap', async ({ app }) => {
    await app.getByRole('button', { name: 'Open Sessions' }).click();
    const folders = app.locator('[data-testid="session-folder"]');
    await expect(folders.first()).toBeVisible();

    // A row's own height, read while the folders are still expanded.
    const rowHeight = await app.evaluate(() => {
      const row = document.querySelector('[data-testid="session-item"]');
      return row ? Math.round(row.getBoundingClientRect().height) : 0;
    });
    expect(rowHeight).toBeGreaterThan(0);

    // Collapse every folder through its own header — the name is inside the
    // clickable row, and the demo folders open expanded. Collapsing only the
    // first leaves no two CLOSED neighbours to measure.
    const count = await folders.count();
    for (let i = 0; i < count; i += 1) {
      const name = folders.nth(i).locator('span.font-semibold').first();
      if (await name.isVisible()) await name.click();
    }

    const gaps = await app.evaluate(() => {
      const groups = Array.from(document.querySelectorAll('[data-testid="session-folder"]'));
      const read = (el: Element) => {
        const header = el.firstElementChild as HTMLElement;
        return {
          top: Math.round(header.getBoundingClientRect().top),
          bottom: Math.round(header.getBoundingClientRect().bottom),
          height: Math.round(header.getBoundingClientRect().height),
          open: el.querySelector('[data-testid="session-item"]') !== null,
        };
      };
      const measured = groups.map(read);
      const closedGaps: number[] = [];
      for (let i = 1; i < measured.length; i += 1) {
        // Only two CLOSED neighbours: a group that owns rows keeps the group
        // gap, and that gap is measured from its last row, not its header.
        if (!measured[i - 1].open && !measured[i].open) {
          closedGaps.push(measured[i].top - measured[i - 1].bottom);
        }
      }
      return { measured, closedGaps };
    });

    const closed = gaps.measured.filter((m) => !m.open);
    expect(closed.length).toBeGreaterThanOrEqual(2);
    expect(gaps.closedGaps.length).toBeGreaterThan(0);

    // The gap: 4px (`mb-1`) against the 16px (`mb-4`) the group gap imposed.
    for (const gap of gaps.closedGaps) expect(gap).toBeLessThanOrEqual(8);

    // The height: a closed folder's header is built like a row, so it must not
    // tower over the rows it replaces. 2px of tolerance is the rounding of the
    // 27px action boxes inside a 35px row against a row's own 33px.
    for (const header of closed) expect(header.height).toBeLessThanOrEqual(rowHeight + 2);
  });

  test('draws a transcript card and the composer on the same frame', async ({ harness, page }) => {
    const server = await harness('real');
    const workspace = await seedWorkspace(server, 'e2e-mobile-gutter');

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.getByText('e2e-mobile-gutter').first()).toBeVisible();

    const input = page.locator(`[data-testid="${TESTID.composerInput}"]`);
    await input.fill('tool:bash then answer');
    // A bare Enter inserts a newline on the phone variant (no Shift key on a
    // soft keyboard), so the send control is the only way to dispatch.
    await page.getByRole('button', { name: /send message/i }).first().click();
    await expect(page.getByRole('button', { name: /^Expand Bash/ }).first()).toBeVisible({ timeout: 30_000 });

    const frames = await page.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right) };
      };
      const section = document.querySelector('[data-tool-section]');
      const card = section?.querySelector('div.overflow-hidden.rounded-xl');
      const composerCard = document.querySelector('[data-testid="composer-input"]')?.closest('div.rounded-xl');
      const bubble = document.querySelector('div.bg-paper.rounded-xl');
      // The two gutters, read from the elements that own them.
      const scroller = (section?.closest('.scrollbar-overlay-container') ?? null) as HTMLElement | null;
      const dock = composerCard?.parentElement?.parentElement ?? null;
      return {
        toolCard: rect(card),
        composerCard: rect(composerCard),
        bubble: rect(bubble),
        scrollerPadLeft: scroller ? getComputedStyle(scroller).paddingLeft : null,
        dockPadLeft: dock ? getComputedStyle(dock).paddingLeft : null,
      };
    });

    expect(frames.toolCard).not.toBeNull();
    expect(frames.composerCard).not.toBeNull();

    // The transcript's own gutter is `pl-4` on a phone — deliberately one step
    // wider than the composer dock's `pl-3`, which is the pairing the reader
    // approved. So each card is measured against ITS OWN gutter rather than
    // against the other: a card that drifted off its gutter would otherwise
    // pass as long as the two happened to agree.
    expect(frames.scrollerPadLeft).toBe('16px');
    expect(frames.dockPadLeft).toBe('12px');
    expect(frames.toolCard!.left).toBe(16);
    expect(frames.composerCard!.left).toBe(12);

    // The right edge is NOT asserted against the composer: the transcript is a
    // scroll container, so its right padding is one step smaller to cancel the
    // scrollbar's own width — and that width is 0 on an overlay-scrollbar
    // platform and 8px on a classic one. What IS stable is that both framed
    // blocks inside the scroller end on the same edge.
    expect(frames.bubble!.right).toBe(frames.toolCard!.right);

    workspace.dispose();
  });

  /**
   * The phone's floating cards sit on the composer's gutter, the menu glyph
   * starts on the left drawer's wordmark, and the header's right-panel toggle
   * shares the right drawer's close-control axis.
   *
   * The composer is `px-3` (12px) inside its dock, while the floating cards
   * used the desktop's 5px gutter: measured at 412px the drawer card sat at 5
   * and the composer at 12, and the header's panel toggle ended at 406 while
   * the drawer's close control ended at 394. The menu card then drew its 20px
   * glyph 8px right of the wordmark because the card carried a label's 12px
   * inset around a control that has its own bearing in a 36px box. A class list
   * cannot show any of them; they are flex boxes resolved by a browser.
   */
  test('puts the floating cards on the composer gutter and the header controls on the drawer lines', async ({ app }) => {
    const composer = app.locator('[data-composer-style]');
    await expect(composer).toBeVisible();
    const width = await app.evaluate(() => window.innerWidth);

    const measure = (selector: string) => app.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { left: Math.round(b.left), right: Math.round(b.right) };
    }, selector);

    const closed = await app.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right) };
      };
      return {
        composer: rect(document.querySelector('[data-composer-style]')),
        rightToggle: rect(document.querySelector('button[aria-label="Open Right Panel"]')),
        menuGlyph: rect(document.querySelector('[data-mobile-header-card="menu"] button svg')),
      };
    });

    // The composer's own gutter: `ComposerDockFrame` is `px-3` on a phone.
    expect(closed.composer!.left).toBe(12);
    expect(closed.composer!.right).toBe(width - 12);

    // A glyph-only menu card sits on the drawer's wordmark, not on the label
    // inset: 4px of card padding + the hamburger's 8px bearing = the 25px line.
    await app.getByRole('button', { name: 'Open Sessions' }).click();
    const closeSidebar = app.getByRole('button', { name: 'Close sidebar' });
    await expect(closeSidebar).toBeVisible();
    const wordmark = await measure('[data-mobile-drawer-card="header"] span.font-bold');
    expect(closed.menuGlyph!.left).toBe(wordmark!.left);
    await closeSidebar.click();
    await expect(app.getByRole('button', { name: 'Open Sessions' })).toBeVisible();

    await app.getByRole('button', { name: 'Open Right Panel' }).click();
    const close = app.getByRole('button', { name: 'Close right sidebar' });
    await expect(close).toBeVisible();

    const open = await app.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right) };
      };
      const closeButton = document.querySelector('button[aria-label="Close right sidebar"]');
      return {
        drawer: rect(closeButton?.closest('[data-mobile-float="drawer"]')),
        close: rect(closeButton),
      };
    });

    // The card's margin is the composer's, and the two panel controls end on
    // one line (both rows inset their controls by the same 12px).
    expect(open.drawer!.left).toBe(closed.composer!.left);
    expect(open.drawer!.right).toBe(closed.composer!.right);
    expect(open.close!.right).toBe(closed.rightToggle!.right);
  });

  /**
   * The settings band is a CARD HEADER on a phone, so it sits on the left
   * drawer's line: its title starts on the wordmark and its X on the close
   * control. Measured before this at 412x915: the sheet inset 16px against the
   * drawer's 12 (title 4px right), and its 30px close box put the glyph centre
   * 3px off the drawer's 36px close.
   */
  test('puts the settings band on the left drawer header line', async ({ app }) => {
    await app.getByRole('button', { name: 'Open Sessions' }).click();
    const leftClose = app.getByRole('button', { name: 'Close sidebar' });
    await expect(leftClose).toBeVisible();

    const left = await app.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right) };
      };
      return {
        close: rect(document.querySelector('[data-mobile-drawer-card="header"] button[aria-label="Close sidebar"]')),
        wordmark: rect(document.querySelector('[data-mobile-drawer-card="header"] span.font-bold')),
      };
    });

    await app.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(app.getByRole('button', { name: 'Close settings' })).toBeVisible();

    const settings = await app.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right) };
      };
      return {
        close: rect(document.querySelector('[data-mobile-settings-band] button[aria-label="Close settings"]')),
        title: rect(document.querySelector('[data-mobile-settings-band] h3')),
      };
    });

    expect(settings.close!.left).toBe(left.close!.left);
    expect(settings.close!.right).toBe(left.close!.right);
    expect(settings.title!.left).toBe(left.wordmark!.left);
  });

  /**
   * The drawer's panel reload, the floating jump control and the drawer's own
   * close share ONE axis; the jump control can then be moved and the position
   * survives as a GLOBAL setting.
   *
   * Real mode is deliberate: the mock presets carry demo transcripts with no
   * files behind them, and selecting one makes the server answer a resource
   * with 404. A spawned session has a real user turn (so the jump control
   * exists) and a real workspace (so the Files panel draws its header).
   */
  test('puts the drawer reload, jump control and close on one axis, and moves the jump control', async ({ harness, page }) => {
    const server = await harness('real');
    // A repository, not a bare directory: the Source Control view's trailing
    // three-dot lives in the branch toolbar, which only exists in a repo.
    const workspace = await seedRepoWorkspace(server, 'e2e-mobile-axis');

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.getByText('e2e-mobile-axis').first()).toBeVisible();

    const input = page.locator(`[data-testid="${TESTID.composerInput}"]`);
    await input.fill('tool:bash then answer');
    await page.getByRole('button', { name: /send message/i }).first().click();
    await expect(page.getByRole('button', { name: /^Expand Bash/ }).first()).toBeVisible({ timeout: 30_000 });

    const jump = page.getByRole('button', { name: /Jump to your message/ });
    await expect(jump).toBeVisible();

    const before = await page.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right) };
      };
      return {
        jump: rect(document.querySelector('button[aria-label^="Jump to your message"]')),
        rightToggle: rect(document.querySelector('button[aria-label="Open Right Panel"]')),
      };
    });
    expect(before.jump!.right).toBe(before.rightToggle!.right);

    // Hold past the long-press threshold, then move: a plain drag on the first
    // pixel would be a slightly-moved TAP, which must still open the list.
    const box = await jump.boundingBox();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(500);
    await page.mouse.move(box!.x + box!.width / 2 - 120, box!.y + box!.height / 2 + 160, { steps: 8 });
    await page.mouse.up();

    const after = await page.evaluate(() => {
      const el = document.querySelector('button[aria-label^="Jump to your message"]');
      const b = el?.getBoundingClientRect();
      return {
        left: b ? Math.round(b.left) : null,
        styleLeft: (el?.parentElement as HTMLElement | null)?.style.left ?? '',
      };
    });
    expect(after.left).not.toBe(before.jump!.left);
    expect(after.styleLeft).not.toBe('');

    // The stored slot is app_settings (global), not session UI state.
    await expect.poll(async () => page.evaluate(async () => {
      const response = await fetch('/api/settings');
      const body = await response.json();
      return body.settings?.omp_mobile_turn_jump_position;
    })).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });

    await page.getByRole('button', { name: 'Open Right Panel' }).click();
    const close = page.getByRole('button', { name: 'Close right sidebar' });
    await expect(close).toBeVisible();
    const refresh = page.getByRole('button', { name: 'Refresh', exact: true }).first();
    await expect(refresh).toBeVisible();

    const axes = await page.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { left: Math.round(b.left), right: Math.round(b.right), cx: Math.round(b.left + b.width / 2) };
      };
      const closeButton = document.querySelector('button[aria-label="Close right sidebar"]');
      const drawer = closeButton?.closest('[data-mobile-float="drawer"]');
      const refreshButton = [...(drawer?.querySelectorAll('button') ?? [])]
        .find((button) => button.getAttribute('aria-label') === 'Refresh');
      return { close: rect(closeButton), refresh: rect(refreshButton) };
    });
    expect(axes.refresh!.cx).toBe(axes.close!.cx);
    expect(axes.refresh!.right).toBe(axes.close!.right);

    // The view's own rightmost action is the Source Control branch bar's
    // three-dot. Its box is 21px (13px glyph + `p-1`), so sharing the row's
    // right padding put its centre 7.5px right of the 36px reload above it;
    // the trailing margin in `BranchToolbar` is that half-difference.
    await page.getByRole('button', { name: 'Source Control' }).click();
    await expect(page.getByRole('button', { name: 'View Options' })).toBeVisible();
    const bodyAxis = await page.evaluate(() => {
      const rect = (el: Element | null | undefined) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { right: Math.round(b.right), cx: Math.round(b.left + b.width / 2) };
      };
      const closeButton = document.querySelector('button[aria-label="Close right sidebar"]');
      const drawer = closeButton?.closest('[data-mobile-float="drawer"]');
      const refreshButton = [...(drawer?.querySelectorAll('button') ?? [])]
        .find((button) => button.getAttribute('aria-label') === 'Refresh');
      const viewOptions = drawer?.querySelector('button[aria-label="View Options"]');
      return { close: rect(closeButton), refresh: rect(refreshButton), viewOptions: rect(viewOptions) };
    });
    expect(bodyAxis.viewOptions!.cx).toBe(bodyAxis.refresh!.cx);
    expect(bodyAxis.viewOptions!.cx).toBe(bodyAxis.close!.cx);

    workspace.dispose();
  });

  /**
   * The settings X, the commit-history X and the left drawer's X are ONE column.
   *
   * Measured at 412x915 before this: the drawer's mark was a 36px box but the
   * history card kept `tap-target` (44px) with `-mr-1`, so its centre sat 4px
   * right of the drawer's; the settings band's 36px box was 1px left in the
   * classic chrome, where the sheet owns a side border the drawer header does
   * not. Both chromes are measured because they fail differently.
   */
  test('puts the settings and history close marks on the left drawer close column', async ({ harness, page }) => {
    const server = await harness('real');
    const workspace = await seedRepoWorkspace(server, 'e2e-mobile-x');
    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.getByText('e2e-mobile-x').first()).toBeVisible();

    const read = (selector: string) => page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return {
        left: Math.round(b.left),
        right: Math.round(b.right),
        cy: Math.round(b.top + b.height / 2),
      };
    }, selector);

    const measure = async (chrome: 'floating' | 'classic') => {
      await page.evaluate((value) => document.documentElement.setAttribute('data-mobile-chrome', value), chrome);
      await page.waitForTimeout(400);

      await page.getByRole('button', { name: 'Open Sessions' }).click();
      await page.waitForTimeout(500);
      const drawerClose = await read('[data-mobile-drawer-card="header"] button[aria-label="Close sidebar"]');

      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Close settings' })).toBeVisible();
      const settingsClose = await read('[data-mobile-settings-band] button[aria-label="Close settings"]');
      await page.getByRole('button', { name: 'Close settings' }).click();
      await page.waitForTimeout(500);
      await page.getByRole('button', { name: 'Close sidebar' }).click();
      await page.waitForTimeout(500);

      await page.getByRole('button', { name: 'Open Right Panel' }).click();
      await page.waitForTimeout(600);
      await page.getByRole('button', { name: 'Source Control' }).click();
      await page.waitForTimeout(600);
      await page.getByRole('button', { name: 'Commit History' }).click();
      await expect(page.getByRole('button', { name: 'Close commit history' })).toBeVisible();
      const historyClose = await read('button[aria-label="Close commit history"]');
      const activeMode = await page.evaluate(() => {
        const button = document.querySelector('[data-mobile-history-header] button[aria-pressed="true"]');
        const glyph = button?.querySelector('svg');
        const pill = glyph?.parentElement;
        if (!button || !pill) return null;
        const b = button.getBoundingClientRect();
        const p = pill.getBoundingClientRect();
        return { button: Math.round(b.width), pill: Math.round(p.width), pillHeight: Math.round(p.height) };
      });

      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      await page.getByRole('button', { name: 'Close right sidebar' }).click();
      await page.waitForTimeout(400);

      return { drawerClose, settingsClose, historyClose, activeMode };
    };

    for (const chrome of ['floating', 'classic'] as const) {
      const marks = await measure(chrome);
      expect(marks.settingsClose!.left).toBe(marks.drawerClose!.left);
      expect(marks.settingsClose!.right).toBe(marks.drawerClose!.right);
      expect(marks.historyClose!.left).toBe(marks.drawerClose!.left);
      expect(marks.historyClose!.right).toBe(marks.drawerClose!.right);
      // Horizontal line too: the three headers are the same 40px row.
      expect(marks.settingsClose!.cy).toBe(marks.drawerClose!.cy);
      expect(marks.historyClose!.cy).toBe(marks.drawerClose!.cy);
      // The selected mode's fill is a 21px pill around the 13px glyph, inside
      // the 36px control box — not a 36px block.
      expect(marks.activeMode!.pill).toBe(21);
      expect(marks.activeMode!.pillHeight).toBe(21);
      expect(marks.activeMode!.pill).toBeLessThan(marks.activeMode!.button);
    }

    workspace.dispose();
  });

  /**
   * The APK control in the drawer footer carries a glyph, like its neighbours.
   *
   * Measured in the browser before the fix: the phone's footer drew `Get APK` with
   * no mark beside it while Settings / About / Desktop all had one — the link
   * branch of the shared control rendered the word alone, and the mobile pair
   * ALWAYS takes that branch (`canSelfUpdate` refuses Android and iOS, which
   * install through their own paths). A unit test on the component can assert the
   * `<svg>` exists; only this layer proves it is on the phone's screen, in the row,
   * at the size the other glyphs use.
   */
  test('the APK offer in the drawer footer draws its glyph beside the word', async ({ harness, page }) => {
    const server = await harness('mock');
    // The real route reads GitHub, which would make this spec depend on the network
    // and on a release that happens to carry an APK. The stub is the seam; the
    // control, the footer and the drawer are real.
    await page.route('**/api/updates/android', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          url: 'https://github.com/kabmo-labs/kabmo/releases/download/v9.9.9/Kabmo-9.9.9-android.apk',
          latest: '9.9.9',
          releaseUrl: 'https://github.com/kabmo-labs/kabmo/releases/tag/v9.9.9',
          direct: true,
        }),
      });
    });
    await openApp(page, server.baseURL);

    await page.getByRole('button', { name: 'Open Sessions' }).click();
    const control = page.getByRole('link', { name: 'Install Kabmo 9.9.9 for Android' });
    await expect(control).toBeVisible();
    await expect(control).toContainText('Get APK');

    // The glyph, measured rather than assumed: an `<svg>` with no box would satisfy
    // a DOM query and still be invisible on screen.
    const glyph = await control.locator('svg').evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { width: Math.round(box.width), height: Math.round(box.height) };
    });
    expect(glyph.width).toBeGreaterThan(0);
    expect(glyph.height).toBeGreaterThan(0);

    // And it is the row's own size — Settings / About / Desktop draw at 14 — so the
    // APK control is not the one entry a pixel off from its neighbours.
    const neighbour = await page
      .getByRole('button', { name: 'About' })
      .locator('svg')
      .evaluate((element) => Math.round(element.getBoundingClientRect().width));
    expect(glyph.width).toBe(neighbour);
  });

  /**
   * The phone's terminal takes the TEXTAREA, not the container.
   *
   * ghostty focuses its container (the hardware `keydown` surface) and focuses
   * it AGAIN on a 0 ms timer; a phone's input is `beforeinput` on the renderer's
   * textarea, so the container focus opened no keyboard and swallowed the first
   * characters. Measured on this layout: the textarea held focus at mount and
   * the container owned it 12 ms later. The assertion is the element, not the
   * keyboard — a device emulation has no soft keyboard to observe.
   */
  test('the terminal takes the phone textarea focus when the drawer opens on it', async ({ harness, page }) => {
    const server = await harness('real');
    const workspace = await seedWorkspace(server, 'e2e-mobile-terminal-focus');
    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);

    await page.getByRole('button', { name: 'Open Right Panel' }).click();
    await page.getByRole('button', { name: 'Terminal (Bun)' }).click();
    const root = page.locator('[data-terminal-root]');
    await expect(root).toBeVisible({ timeout: 20_000 });
    await expect(root.locator('textarea')).toBeFocused();
  });
});
