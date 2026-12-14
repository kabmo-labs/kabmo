/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The phone floating chrome: the right drawer is one card, the left drawer and
 * the chat header are three, and the settings sheet and editor carry their
 * own chrome on the card. Same contract as the desktop's (`floating.test.ts`) —
 * each claim is a stylesheet rule a component marker selects.
 */

import { describe, expect, test } from 'bun:test';
import { readClientCss, ruleBody } from '@/test-support/glass-css';

describe('the phone floating chrome', () => {
  test('the right drawer stays one card; the left drawer is three cards', async () => {
    const css = await readClientCss('floating.css');
    const [drawer, left, rightChrome, footer] = await Promise.all([
      Bun.file(new URL('./components/mobile/SessionSidebar.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-session-sidebar/Header.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-right-sidebar/Chrome.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-session-sidebar/Footer.tsx', import.meta.url)).text(),
    ]);
    // The right drawer is the one group with no header of its own, so the whole
    // drawer is a single card.
    const right = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-float='drawer']",
    );
    expect(right).toContain('border: 1px solid var(--float-hairline)');
    expect(right).toContain('border-radius: var(--float-radius)');
    expect(right).toContain('overflow: hidden');
    // Both shapes of the right drawer's chrome (the classic header and the
    // tabs strip) are the chat header's 40px. The notch is the SCREEN's, so the
    // card starts at its header — a card that padded for the notch painted an
    // empty band above that header.
    expect(right).toContain('--mobile-right-drawer-header-height: 2.5rem');
    expect(right).not.toContain('padding-top: env(safe-area-inset-top, 0px)');
    expect(right).toContain('--mobile-right-drawer-body-inset: 0px');
    const screen = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-screen='drawer']",
    );
    // One statement for BOTH drawers: the gutter, the notch and the home
    // indicator live outside the cards, so the right card's box is the left
    // drawer's card stack and neither runs under a system bar.
    expect(screen).toContain('padding-top: calc(var(--float-gutter) + env(safe-area-inset-top, 0px))');
    expect(screen).toContain('padding-bottom: calc(var(--float-gutter) + var(--kabmo-safe-bottom))');
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-float='drawer'] [data-mobile-drawer-strip]",
      ),
    ).toContain('height: 2.5rem');
    expect(rightChrome).toContain('var(--mobile-right-drawer-header-height');

    // The left drawer is a scrollless column holding three cards: the app-name
    // header, the panel body, and the footer.
    const root = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-drawer='left']",
    );
    expect(root).toContain('background: transparent');
    expect(root).toContain('gap: var(--float-gutter)');
    expect(root).not.toContain('border: 1px solid');
    const card = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-drawer-card]",
    );
    expect(card).toContain('border: 1px solid var(--float-hairline)');
    expect(card).toContain('border-radius: var(--float-radius)');
    expect(card).toContain('overflow: hidden');
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-drawer-card='panel']",
      ),
    ).toContain('flex: 1 1 0%');

    // The left drawer's header card is EXACTLY as tall as the chat header's
    // cards; the notch is paid for by the drawer root, not by the card.
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-drawer-card='header']",
      ),
    ).toContain('--mobile-drawer-header-height: 2.5rem');
    expect(root).not.toContain('padding-top:');
    expect(left).toContain('var(--mobile-drawer-header-height');
    expect(left).toContain('var(--mobile-drawer-header-padding-top');
    // The footer is that card's mirror: the same outer height, with the bottom
    // inset moved out to the drawer root the way the notch moved off the
    // header. The selector also appears in a combined flex rule above, so the
    // assertion names the variable that only the standalone block declares.
    expect(css).toContain(
      "[data-mobile-drawer-card='footer'] {\n  --mobile-drawer-footer-height: calc(2.5rem - 2px);",
    );
    // The footer card ends above the home indicator because the SCREEN reserves
    // it, not because the drawer root pads for it.
    expect(root).not.toContain('padding-bottom:');
    expect(footer).toContain('var(--mobile-drawer-footer-height');
    expect(footer).toContain('var(--mobile-drawer-footer-padding-bottom');

    expect(drawer).toContain('data-mobile-drawer="left"');
    expect(drawer).not.toContain('data-mobile-float="drawer"');
    expect(drawer.match(/data-mobile-drawer-card=/g)?.length).toBe(2);
    expect(left).toContain('data-mobile-drawer-card="header"');
    // The header row must NOT paint a canvas well of its own. The well rule in
    // `glass.css` is (0,6,0) and the card fill is (0,4,1), so `bg-canvas` on
    // this row won the cascade under the glass surface and left the header card
    // transparent while the panel card beside it painted `--glass-card`. The
    // row inherits the drawer's canvas in the flat chrome and the card marker
    // owns the fill in the floating one.
    const headerTag = left.slice(left.indexOf('data-mobile-drawer-card="header"'));
    expect(headerTag.match(/className="([^"]*)"/)?.[1] ?? '').not.toContain('bg-canvas');
    // Same rule for the footer card's row: an opaque canvas row painted over
    // the card made the footer `rgb(33,37,43)` against the header and list
    // card's `rgb(40,44,52)` in the classic surface — the card's own
    // `--float-surface` must be the only fill.
    expect(footer.match(/className="([^"]*)"/)?.[1] ?? '').not.toContain('bg-canvas');
  });

  test('the chat header is three groups and the title is not a card', async () => {
    const css = await readClientCss('floating.css');
    const row = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-header-row]",
    );
    expect(row).toContain('background: transparent');
    expect(row).toContain('border-bottom: 0');
    expect(row).toContain('--mobile-header-inset: var(--float-gutter)');
    // The drawer cards start at the window gutter; the header cards take the
    // same line rather than the drag row's vertical centre.
    expect(row).toContain('align-items: flex-start');
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-header-card]",
      ),
    ).toContain('margin-top: var(--float-gutter)');
    const card = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-header-card]",
    );
    expect(card).toContain('border: 1px solid var(--float-hairline)');
    expect(card).toContain('border-radius: var(--float-radius)');
    const title = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-header-title]",
    );
    expect(title).not.toContain('border:');
    expect(title).toContain('var(--theme-canvas) 75%');
    expect(title).toContain('transparent 100%');

    const header = await Bun.file(
      new URL('./components/mobile/mobile-main-view/Header.tsx', import.meta.url),
    ).text();
    expect(header).toContain('data-mobile-header-card="menu"');
    expect(header).toContain('data-mobile-header-title');
    expect(header).toContain('data-mobile-header-card="tools"');
    expect(header).not.toContain('data-mobile-float="header"');
  });

  test('the phone cards take the composer gutter, and the header cards its inset', async () => {
    const css = await readClientCss('floating.css');
    const floatingWindow = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile]",
    );
    // The phone gutter is stated once at `:root` (a portalled card cannot see
    // the app window), and the window maps `--float-gutter` onto it.
    expect(floatingWindow).toContain('--float-gutter: var(--float-phone-gutter)');
    expect(css).toContain('--float-phone-gutter: 0.75rem;');
    // The right drawer's close control is one card gutter + hairline inside the
    // window; the panel headers and the floating jump control read this.
    expect(floatingWindow).toContain('--mobile-panel-edge: calc(var(--float-gutter) + 1px)');
    expect(ruleBody(css, '.app-window[data-mobile]')).toContain('--mobile-panel-edge: 0px');
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-header-card]",
      ),
    ).toContain('padding-inline: 0.75rem');
    // The menu card is one glyph-only control, not a labelled row: its 4px
    // inset plus the hamburger's own 8px bearing is the drawer's 12px line.
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-header-card='menu']",
      ),
    ).toContain('padding-inline: 0.25rem');
    // A drawer panel's reload/refresh mark is the same 36px box as the drawer's
    // close control, so their glyph centres (and edges) share one axis.
    expect(
      ruleBody(
        css,
        ".app-window[data-mobile] [data-mobile-float='drawer'] [data-panel-header] [data-header-button]",
      ),
    ).toContain('width: 2.25rem');
    expect(
      ruleBody(
        css,
        ".app-window[data-mobile] [data-mobile-float='drawer'] [data-panel-trailing-action]",
      ),
    ).toContain('margin-right: 7.5px');
    expect(
      ruleBody(css, '.app-window[data-mobile] [data-mobile-settings-band]'),
    ).toContain('--settings-band-inset: 0.75rem');
    expect(
      ruleBody(css, '.app-window[data-mobile] [data-mobile-settings-band]'),
    ).toContain('--settings-band-height: calc(2.5rem - 2px)');
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='classic'] .app-window[data-mobile] [data-mobile-settings-band]",
      ),
    ).toContain('calc(3.5rem - 2px + env(safe-area-inset-top, 0px))');
    expect(
      ruleBody(css, '.app-window[data-mobile] [data-mobile-history-header]'),
    ).toContain('padding-top: 0');
    expect(
      ruleBody(
        css,
        '.app-window[data-mobile] [data-mobile-history-header] > div:first-child',
      ),
    ).toContain('height: calc(2.5rem - 2px)');
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='classic'] .app-window[data-mobile] [data-mobile-history-header] > div:first-child",
      ),
    ).toContain('height: 3.5rem');
    expect(
      ruleBody(
        css,
        ".app-window[data-mobile] [data-mobile-settings-band] button[aria-label='Close settings']",
      ),
    ).toContain('width: 2.25rem');
  });

  test('the settings sheet and the editor are cards too, with their chrome on the card', async () => {
    const css = await readClientCss('floating.css');
    const sheet = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-settings]",
    );
    expect(sheet).toContain('padding: var(--float-gutter)');
    // The scrim stays: it is the ground the card is lifted off, not the card.
    expect(sheet).not.toContain('background-color: transparent');

    const card = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-settings-card]",
    );
    expect(card).toContain('border: 1px solid var(--float-hairline)');
    expect(card).toContain('border-radius: var(--float-radius)');
    expect(card).toContain('--settings-band-padding-top: 0px');
    expect(sheet).toContain('padding-top: calc(var(--float-gutter) + env(safe-area-inset-top, 0px))');
    expect(sheet).toContain('padding-bottom: calc(var(--float-gutter) + var(--kabmo-safe-bottom))');
    // The band is the card's own top edge.
    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-settings-band],\nhtml[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-settings-list],\nhtml[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-settings-sidebar],\nhtml[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-settings-footer]",
      ),
    ).toContain('background-color: transparent');

    const surface = ruleBody(
      css,
      "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-editor],\nhtml[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-diff]",
    );
    expect(surface).toContain('top: calc(var(--float-gutter) + env(safe-area-inset-top, 0px))');
    expect(surface).toContain('bottom: calc(var(--float-gutter) + var(--kabmo-safe-bottom))');
    expect(surface).toContain('height: auto');
    expect(surface).toContain('--mobile-editor-header-height: 2.5rem');
    expect(surface).toContain('border: 1px solid var(--float-hairline)');

    expect(
      ruleBody(
        css,
        "html[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-editor-header],\nhtml[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-diff-header],\nhtml[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-surface-tabs],\nhtml[data-mobile-chrome='floating'] .app-window[data-mobile] [data-mobile-editor-status]",
      ),
    ).toContain('background-color: transparent');

    const [modal, band, editor, diff] = await Promise.all([
      Bun.file(new URL('./components/settings/Modal.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/settings/Band.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-right-sidebar/FullEditor.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-right-sidebar/FullDiff.tsx', import.meta.url)).text(),
    ]);
    expect(modal).toContain('data-mobile-settings-card=""');
    // The sheet's own scrollers stop reserving the bar the card already clears.
    expect(modal).toContain('var(--mobile-settings-content-inset');
    expect(modal).toContain('data-mobile-settings-band=""');
    expect(band).toContain('var(--settings-band-height');
    expect(editor).toContain('data-mobile-editor=""');
    expect(editor).toContain('MobileSurfaceTabs');
    expect(diff).toContain('data-mobile-diff=""');
    expect(diff).toContain('MobileSurfaceTabs');
  });

  test('the About dialog takes the phone card frame, like the settings sheet', async () => {
    const css = await readClientCss('floating.css');
    // It portals to <body>, so this rule cannot be scoped by `.app-window`; the
    // phone host writes the marker and the gutter comes from `:root`.
    const scrim = ruleBody(css, "html[data-mobile-chrome='floating'] [data-mobile-about]");
    expect(scrim).toContain('padding-top: calc(var(--float-phone-gutter) + env(safe-area-inset-top, 0px))');
    expect(scrim).toContain('padding-bottom: calc(var(--float-phone-gutter) + var(--kabmo-safe-bottom))');
    // Full width of that frame: the 512px model-picker cap only exists on a
    // desktop, where the same dialog is the 880px two-column card.
    expect(
      ruleBody(css, "html[data-mobile-chrome='floating'] [data-mobile-about-card]"),
    ).toContain('max-width: none');

    const [dialog, dialogs] = await Promise.all([
      Bun.file(new URL('./components/layout/session-sidebar/about-modal/index.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-session-sidebar/Dialogs.tsx', import.meta.url)).text(),
    ]);
    expect(dialog).toContain("'data-mobile-about'");
    expect(dialog).toContain("'data-mobile-about-card'");
    expect(dialogs).toContain('phone />');
  });
});
