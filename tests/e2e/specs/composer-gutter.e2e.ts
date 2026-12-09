/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The composer's chrome and its draft share ONE left gutter.
 *
 * The paperclip in the attachment row, the harness mark at the start of the
 * model chip, and the draft's first character are the card's left-hand marks,
 * so they read as a column. They did not: the attach button carried `p-1` while
 * the chip carried `px-2`, the paperclip's own path starts 1.75px inside its
 * box, and the draft's `px-3` put its text 8px left of both — measured at
 * 1400x900 on a 684px card, ink began at 18.75px against the harness mark's
 * 21.6px, a 3px staircase that grows with every row added.
 *
 * A unit test cannot see this: happy-dom does no layout, so the assertion would
 * be on a class string rather than on the column the reader sees. Both facts
 * here are measurements — the ink column, and each glyph's inset from its own
 * control's leading edge, which is what keeps the column on a touch screen
 * where `.tap-target` widens the button to 44px.
 */

import { devices, type Page } from '@playwright/test';
import { test, expect, openApp } from '../fixtures/app';
import { seedWorkspace } from '../fixtures/seed';
import { TESTID } from '../fixtures/selectors';

interface Gutter {
  /** Painted left edge of the paperclip, in px from the card's left edge. */
  paperclip: number;
  /** Painted left edge of the harness mark, same origin. */
  harness: number;
  /** Where the draft's first character starts, same origin. */
  text: number;
  /** How far each glyph sits inside its own control's leading edge. */
  paperclipInset: number;
  harnessInset: number;
}

/**
 * Measure the gutter.
 *
 * "Painted left edge" is the SVG's box corrected by its own `viewBox` and the
 * path's bounding box: a 14px lucide icon centres a 12.5px drawing, and the
 * harness mark crops its viewBox to the path. Comparing raw element boxes would
 * have reported the two marks as aligned when their ink was not.
 */
function measureGutter(page: Page): Promise<Gutter | null> {
  return page.evaluate(() => {
    const card = document.querySelector('[data-composer-style]');
    const paperclip = card?.querySelector('.composer-attach-row button svg');
    // `data-harness` also sits on the glyph's WRAPPER span; `data-harness-id`
    // is only on the `<svg>`, which is the element that has a viewBox.
    const harness = card?.querySelector('.composer-toolbar-row svg[data-harness-id]');
    if (!card || !paperclip || !harness) return null;

    const origin = card.getBoundingClientRect().x;
    const inkLeft = (svg: SVGSVGElement) => {
      const rect = svg.getBoundingClientRect();
      const viewBox = svg.viewBox.baseVal;
      const box = svg.getBBox();
      const scale = rect.width / (viewBox.width || rect.width);
      return rect.x - origin + (box.x - viewBox.x) * scale;
    };
    const controlLeft = (svg: SVGSVGElement) => (svg.closest('button') as HTMLElement).getBoundingClientRect().x - origin;
    // The draft's content box is where its first character starts; the glyph's
    // own side bearing is sub-pixel and shared by every line of the draft.
    const draft = card.querySelector('[data-testid="composer-input"]') as HTMLTextAreaElement | null;
    if (!draft) return null;
    const style = getComputedStyle(draft);
    const text = draft.getBoundingClientRect().x - origin
      + parseFloat(style.paddingLeft)
      + parseFloat(style.borderLeftWidth);

    return {
      paperclip: inkLeft(paperclip as SVGSVGElement),
      harness: inkLeft(harness as SVGSVGElement),
      text,
      paperclipInset: inkLeft(paperclip as SVGSVGElement) - controlLeft(paperclip as SVGSVGElement),
      harnessInset: inkLeft(harness as SVGSVGElement) - controlLeft(harness as SVGSVGElement),
    };
  });
}

/** Both facts, asserted together so a failure names the row that moved. */
function expectOneColumn(gutter: Gutter | null) {
  expect(gutter).not.toBeNull();
  const measured = gutter as Gutter;
  // The staircase: the two marks must paint at the same x, within the
  // sub-pixel rounding of two different icon sets.
  expect(Math.abs(measured.paperclip - measured.harness)).toBeLessThanOrEqual(1);
  // The column has to survive the touch floor: the glyph stays at its control's
  // leading inset instead of floating to the middle of a widened hit area.
  expect(Math.abs(measured.paperclipInset - measured.harnessInset)).toBeLessThanOrEqual(1);
  // The draft's text starts on the same column as the two marks, not 8px to
  // their left as `px-3` left it.
  expect(Math.abs(measured.text - measured.paperclip)).toBeLessThanOrEqual(1);
}

interface ControlBox {
  /** Card-relative x centre. */
  center: number;
  /** Card-relative box edges, for the row's gap. */
  left: number;
  right: number;
  /** Vertical centre, for proving two controls share a row. */
  middle: number;
  width: number;
}

interface TrailingRow {
  expand: ControlBox;
  send: ControlBox;
  mic: ControlBox;
  /** The action cluster's own column gap. */
  gap: number;
}

/** The card-relative box of each trailing control, or null if one is absent. */
function measureTrailingRow(page: Page): Promise<TrailingRow | null> {
  return page.evaluate(() => {
    const card = document.querySelector('[data-composer-style]');
    if (!card) return null;
    const origin = card.getBoundingClientRect().x;
    const box = (el: Element | null): ControlBox | null => {
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      return {
        center: rect.x + rect.width / 2 - origin,
        left: rect.left - origin,
        right: rect.right - origin,
        middle: rect.y + rect.height / 2,
        width: rect.width,
      };
    };
    const expandEl = document.querySelector('[aria-label="Maximize composer"]');
    const sendEl = document.querySelector('[aria-label="Send message"]');
    const expand = box(expandEl);
    const send = box(sendEl);
    const mic = box(document.querySelector('[title^="Voice input"]'));
    if (!expand || !send || !mic || !sendEl?.parentElement) return null;
    return { expand, send, mic, gap: parseFloat(getComputedStyle(sendEl.parentElement).columnGap || '0') };
  });
}

/** The mode chips' box edges, and the Stop column computed from Send's cluster. */
function measureModeChips(page: Page): Promise<{
  planRight: number;
  goalLeft: number;
  goalCenter: number;
  stopCenter: number;
} | null> {
  return page.evaluate(() => {
    const card = document.querySelector('[data-composer-style]');
    const plan = card?.querySelector('[aria-label="Enter plan mode"]');
    const goal = card?.querySelector('[aria-label="Set a goal"]');
    const send = card?.querySelector('[aria-label="Send message"]');
    if (!card || !plan || !goal || !send) return null;
    const cardRect = card.getBoundingClientRect();
    const sendRect = send.getBoundingClientRect();
    // Stop takes Send's own box and sits one `gap-1.5` before it in the action
    // cluster, so its centre is readable without a run in flight.
    const gap = parseFloat(getComputedStyle(send.parentElement as Element).columnGap || '0');
    return {
      planRight: plan.getBoundingClientRect().right - cardRect.left,
      goalLeft: goal.getBoundingClientRect().left - cardRect.left,
      goalCenter: goal.getBoundingClientRect().left + goal.getBoundingClientRect().width / 2 - cardRect.left,
      stopCenter: sendRect.left - cardRect.left - gap - sendRect.width / 2,
    };
  });
}

test.describe('composer gutter', () => {
  test('the paperclip and the harness mark share one column', async ({ harness, page }) => {
    const server = await harness('mock');
    const workspace = await seedWorkspace(server, 'e2e-composer-gutter');

    await openApp(page, `${server.baseURL}/?folderId=${workspace.id}`);
    await expect(page.locator(`[data-testid="${TESTID.composerInput}"]`)).toBeVisible();

    expectOneColumn(await measureGutter(page));
  });

  test('the column holds on a touch screen, where the hit area widens', async ({ harness, page }) => {
    const server = await harness('mock');
    const workspace = await seedWorkspace(server, 'e2e-composer-gutter-touch');

    // A real device context, not a narrow viewport: `.tap-target`'s 44px floor
    // is behind `(pointer: coarse)`, which only a device emulation reports.
    const browser = page.context().browser();
    expect(browser).not.toBeNull();
    const phone = await browser!.newContext({ ...devices['Pixel 7'] });
    try {
      const touch = await phone.newPage();
      await openApp(touch, `${server.baseURL}/?folderId=${workspace.id}`);
      await expect(touch.locator(`[data-testid="${TESTID.composerInput}"]`)).toBeVisible();

      const gutter = await measureGutter(touch);
      expectOneColumn(gutter);
      // The floor is real here, so the widening is the thing being survived.
      const width = await touch.evaluate(() => {
        const button = document.querySelector('.composer-attach-row button');
        return button ? Math.round(button.getBoundingClientRect().width) : 0;
      });
      expect(width).toBeGreaterThanOrEqual(44);
    } finally {
      await phone.close();
    }
  });

  test('the stretch and send share the trailing column, and the mic sits beside Send', async ({ harness, page }) => {
    const server = await harness('mock');
    const workspace = await seedWorkspace(server, 'e2e-composer-trailing-column');

    // A fine pointer reproduces the old defect: the phone arrangement still runs
    // (the window is 390px), but `.tap-target`'s 44px floor does not, so the
    // stretch control's old `p-1` box was 22px wide against Send's and the
    // mic's 32px — its glyph sat 5px right of the column they share.
    //
    // The mic no longer shares that column: it moved into the toolbar beside
    // Send (Stop took its draft-row slot), so this pins the new arrangement —
    // one trailing column for the stretch and Send, and the mic one cluster gap
    // to Send's left in the same row.
    const browser = page.context().browser();
    expect(browser).not.toBeNull();
    const narrow = await browser!.newContext({ viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: false });
    try {
      const p = await narrow.newPage();
      await openApp(p, `${server.baseURL}/?folderId=${workspace.id}`);
      await expect(p.locator(`[data-testid="${TESTID.composerInput}"]`)).toBeVisible();

      const row = await measureTrailingRow(p);
      expect(row).not.toBeNull();
      const { expand, send, mic, gap } = row as TrailingRow;
      // The stretch control stays on Send's column and takes its box.
      expect(Math.abs(expand.center - send.center)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(expand.width - send.width)).toBeLessThanOrEqual(0.5);
      // The mic is a toolbar neighbour, not a second column: same row, same
      // box, touching Send across the cluster's own gap.
      expect(Math.abs(mic.middle - send.middle)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(mic.width - send.width)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(send.left - (mic.right + gap))).toBeLessThanOrEqual(0.5);
    } finally {
      await narrow.close();
    }
  });

  test('the goal chip lands on the stop column with the row gap', async ({ harness, page }) => {
    const server = await harness('mock');
    const workspace = await seedWorkspace(server, 'e2e-composer-mode-column');

    // The same fine pointer as the trailing-column case: `.tap-chip`'s 44px
    // floor does not apply, and the Goal chip's content-width 28px box put its
    // glyph 2px inside the Stop column while sitting 2px from Plan.
    const browser = page.context().browser();
    expect(browser).not.toBeNull();
    const narrow = await browser!.newContext({ viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: false });
    try {
      const p = await narrow.newPage();
      await openApp(p, `${server.baseURL}/?folderId=${workspace.id}`);
      await expect(p.locator(`[data-testid="${TESTID.composerInput}"]`)).toBeVisible();

      const chips = await measureModeChips(p);
      expect(chips).not.toBeNull();
      const measured = chips as { planRight: number; goalLeft: number; goalCenter: number; stopCenter: number };
      expect(Math.abs(measured.goalCenter - measured.stopCenter)).toBeLessThanOrEqual(0.5);
      // Box to box: the pair takes the row's own `gap-1.5` (6px).
      expect(Math.abs(measured.goalLeft - measured.planRight - 6)).toBeLessThanOrEqual(0.5);
    } finally {
      await narrow.close();
    }
  });
});
