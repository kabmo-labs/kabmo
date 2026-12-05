/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The tabbed phone drawer's LAYOUT, as a contract rather than a picture.
 *
 * Two defects lived here and happy-dom cannot lay out, so the behaviour suite
 * next door asserted neither:
 *
 * - the tab body was a plain `h-full` block, so the session list's `flex-1` was
 *   inert, the list grew to its content and painted over the drawer footer;
 * - the strip took the MOBILE title-bar density under a header that already owns
 *   the title bar, adding a second 56px band and a second safe-area inset.
 *
 * The class contract is what this suite can hold; `mobile-dock.e2e.ts` measures
 * the pixels on a Pixel-7 viewport with an overflowing list.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import {
  disposeDrawerHarness,
  installDrawerHarness,
  mountDrawer,
  resetDrawerHarness,
  teardownDrawerHarness,
} from '@/test-support/left-drawer-harness.test-util';

let container: HTMLElement;

beforeAll(installDrawerHarness);
afterAll(teardownDrawerHarness);
beforeEach(() => {
  container = resetDrawerHarness();
});
afterEach(disposeDrawerHarness);

describe('the tabs chrome is bounded', () => {
  test('the body is a flex column, so the list cannot cover the footer', async () => {
    await mountDrawer(container, 'tabs');
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    // `PanelTabsColumn` draws strip → body scroller → its mounted-body box →
    // the caller's body box.
    const body = strip.nextElementSibling?.firstElementChild?.firstElementChild as HTMLElement | null;
    expect(body).not.toBeNull();
    // A bare `h-full` block left the list's `flex-1` inert: it grew to its
    // content and painted over the footer below. The fix is the same shape the
    // `classic` chrome gets from the drawer's own flex column.
    expect(body?.className).toContain('flex-col');
    expect(body?.className).toContain('min-h-0');
  });

  test('the strip is an interior 40px row under the wordmark header', async () => {
    await mountDrawer(container, 'tabs');
    const strip = container.querySelector('[role="tablist"]') as HTMLElement;
    // The header above owns the window contract (drag region, notch, 56px
    // title bar). A strip that repeated it pushed the chips a second notch
    // down and cost another 56px — the reported "tabs too far from the top".
    expect(strip.style.height).toBe('2.5rem');
    expect(strip.style.paddingTop).toBe('0px');
    // The active tab now uses the connected row: full-height paper, 8px top
    // corners, open bottom — the same language as a desktop column. Only the
    // ROW loses the title bar.
    const chip = container.querySelector('[role="tab"]') as HTMLElement;
    expect(chip.className).toContain('h-full');
    expect(chip.className).toContain('rounded-t-md');
    expect(chip.className).toContain('border-ink/20');
    expect(chip.style.borderTopLeftRadius).toBe('8px');
  });
});
