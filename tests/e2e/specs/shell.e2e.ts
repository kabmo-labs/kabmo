/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The shell boots and the app renders.
 *
 * This is the smoke spec every other spec depends on: if the server does not
 * start, the client bundle does not build, or hydration throws, nothing below
 * this layer can tell you why — the failures surface as "element not found"
 * three specs later. Pinning it here means a broken bundle reports itself as a
 * broken bundle.
 *
 * The two assertions that matter are the ones a unit test cannot make: the
 * document is served by the real server (SSR shell + client bundle through
 * Bun's own asset routes), and hydration produces a mounted app tree with no
 * console error. `app-root` is the one `data-testid` this layer needs — it is
 * a container to scope every later query, not a name the UI already carries.
 */

import { test, expect, reloadApp } from '../fixtures/app';
import { TESTID } from '../fixtures/selectors';

test.describe('shell', () => {
  test('boots and renders the app root', async ({ app }) => {
    await expect(app.locator(`[data-testid="${TESTID.appRoot}"]`)).toBeVisible();
  });

  test('serves the document with a title and a mounted client bundle', async ({ app }) => {
    await expect(app).toHaveTitle(/Kabmo/i);
    // The bundle is what makes the tree interactive; a shell that rendered but
    // never hydrated would leave `app-root` present and the app dead. A
    // hydrated tree carries the sidebar's New Session control, which only
    // exists in the client-rendered layout. `.first()` because the demo seed
    // renders one per folder.
    await expect(app.getByRole('button', { name: /new session/i }).first()).toBeVisible();
  });

  test('has no console or page errors on a clean boot', async ({ app, harness }) => {
    // The `app` fixture already asserts zero errors at teardown; this spec
    // exists so the assertion has a name and a failing line of its own, and so
    // a reload is exercised too (a boot that only works on the first paint).
    //
    // `reloadApp`, not `page.reload()`: the discarded document's aborted
    // fetches are logged by WebKit as console errors after the reload returns,
    // and only the fixture knows which messages came from before it.
    await reloadApp(app);
    await expect(app.locator(`[data-testid="${TESTID.appRoot}"]`)).toBeVisible();
    const server = await harness('mock');
    expect(server.port).toBeGreaterThan(0);
  });

  test('the health route answers for the running server', async ({ harness }) => {
    const server = await harness('mock');
    const response = await fetch(`${server.baseURL}/api/health`);
    expect(response.ok).toBe(true);
    const payload = (await response.json()) as { ok: boolean; mock: boolean; port: number };
    expect(payload.ok).toBe(true);
    expect(payload.mock).toBe(true);
    expect(payload.port).toBe(server.port);
  });

  /**
   * The floating chrome clears the native window controls on the LEFT, and its
   * last control sits on the activity rail's axis.
   *
   * The single flat navbar this spec used to measure is gone: the floating
   * chrome draws one card per column. A native shell floats its window controls
   * over the page's left edge (`titlebar-area-x`), and a floating card cannot
   * paint its paper and border behind them — so `floating.css` moves the
   * app-name card by the width `hooks/ui/titlebar-inset.ts` publishes as
   * `--titlebar-inset-left`. That property is the half a browser tab can still
   * prove, because it is written from the same expression the shell uses.
   *
   * The right edge needs no overlay arithmetic any more: Windows and Linux draw
   * their caption buttons in the page itself, and macOS owns them on the left.
   * What remains testable is the rail alignment — the last control's right edge
   * must clear `(44 - 28) / 2 = 8px` from its card.
   */
  test('the floating chrome clears the window controls and keeps the last control on the rail axis', async ({ app }) => {
    const inset = await app.evaluate(() =>
      document.documentElement.style.getPropertyValue('--titlebar-inset-left').trim(),
    );
    expect(inset).toBe('env(titlebar-area-x, 0px)');

    await expect(app.locator('[data-float-bar="app"][data-app-name]')).toBeVisible();

    const bar = app.locator('[data-float-bar="controls"]').first();
    await expect(bar).toBeVisible();
    const geometry = await bar.evaluate((element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      const controls = [...element.querySelectorAll('button')];
      const last = controls[controls.length - 1]?.getBoundingClientRect() ?? null;
      return {
        computed: style.paddingRight,
        // The card is a floating surface: its 1px hairline sits OUTSIDE the
        // padding box, so the visible gap is the inset plus that border.
        border: Math.round(parseFloat(style.borderRightWidth)),
        gap: last ? Math.round(rect.right - last.right) : null,
      };
    });

    // A flat `1rem` put the toggle's centre 8px off the rail's axis.
    expect(geometry.computed).toBe('8px');
    expect(geometry.gap).toBe(8 + geometry.border);
  });
});
