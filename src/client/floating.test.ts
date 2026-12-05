/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The floating chrome layout's contract.
 *
 * The layout is CSS: the groups are one card each, but that claim lives in a
 * stylesheet the components only mark with `data-float-card` / `data-float-top`.
 * A marker without a rule, a gutter that drifts from the width the panels
 * reserve, or a card that grows a `backdrop-filter` (which would make it a
 * containing block for the maximised editor's `position: fixed`) are all
 * failures `getComputedStyle` would show only after a click that broke the
 * window.
 */

import { describe, expect, test } from 'bun:test';
import { readClientCss, ruleBody } from '@/test-support/glass-css';
import { FLOATING_CARD_INSET_PX, FLOATING_GUTTER_PX } from '@/shared/lib/workspace/floating-chrome';

describe('floating chrome contract', () => {
  test('the CSS gutter is the width the panel arithmetic reserves', async () => {
    const css = await readClientCss('floating.css');
    expect(css).toContain(`--float-gutter: ${FLOATING_GUTTER_PX}px;`);
    // The card's own border is part of what the panel reserves, or the rail is
    // clipped by the 2px the border eats.
    expect(FLOATING_CARD_INSET_PX).toBe(FLOATING_GUTTER_PX + 2);
  });

  test('one card = gutter, 1px border, radius, clipped content, no filter', async () => {
    const body = ruleBody(await readClientCss('floating.css'), "html[data-chrome='floating'] .app-window[data-desktop] [data-float-card]");
    expect(body).toContain('margin: calc(var(--float-gutter) / 2)');
    expect(body).toContain('width: calc(100% - var(--float-gutter))');
    expect(body).toContain('height: calc(100% - var(--float-gutter))');
    expect(body).toContain('border: 1px solid var(--float-hairline)');
    expect(body).toContain('border-radius: var(--float-radius)');
    expect(body).toContain('overflow: hidden');
    // A filter/transform here makes the card a containing block: the editor's
    // maximised `fixed inset-0` (and any fixed overlay) would size to the card.
    expect(body).not.toContain('backdrop-filter');
    expect(body).not.toContain('transform');
  });

  test('the bars are as wide as the cards under them, and the title is not a card', async () => {
    const css = await readClientCss('floating.css');
    const bar = ruleBody(css, "html[data-chrome='floating'] .app-window[data-desktop] [data-float-bar]");
    // The SAME inset as a card: the app bar matches the left panel's card, the
    // controls bar matches the right panel's card.
    expect(bar).toContain('width: calc(100% - var(--float-gutter))');
    expect(bar).toContain('margin: calc(var(--float-gutter) / 2)');
    const stack = ruleBody(css, "html[data-chrome='floating'] .app-window[data-desktop] [data-float-stack]");
    expect(stack).toContain('flex-direction: column');
    // The session title is a plain line, not a floating card.
    expect(ruleBody(css, "html[data-chrome='floating'] .app-window[data-desktop] [data-session-title]")).not.toContain('border:');
    // Its legibility halo belongs to the LABEL: on the bar it also painted the
    // app wordmark that leads the title while the left panel is collapsed.
    expect(ruleBody(css, "html[data-chrome='floating'] .app-window[data-desktop] [data-session-title]")).not.toContain('text-shadow');
    expect(
      ruleBody(css, '.session-title-label'),
    ).toContain('text-shadow:');
    // The title bar is flush with the window; its content is padded down to
    // the bars' line instead, so there is no gap above it.
    expect(
      ruleBody(css, "html[data-chrome='floating'] .app-window[data-desktop] .chat-title-overlay"),
    ).toContain('top: 0');
  });

  test('under the glass surface the title is the plane, not a canvas band', async () => {
    const [floating, glass] = await Promise.all([
      readClientCss('floating.css'),
      readClientCss('glass.css'),
    ]);
    // The flat shell can hide the transcript behind the canvas the timeline is.
    expect(
      ruleBody(floating, "html[data-chrome='floating'] .app-window[data-desktop] [data-session-title]"),
    ).toContain('var(--theme-canvas)');
    // Glass has no opaque canvas to hide behind — the timeline is the
    // translucent plane, lit by the window's glow — so the strip paints
    // nothing. Measured before: the canvas band read 1.53-1.76:1 against the
    // plane on `one-dark-pro-soft`.
    expect(
      ruleBody(
        glass,
        'html[data-chrome="floating"][data-surface="glass"] .app-window[data-desktop] [data-session-title]',
      ),
    ).toContain('background-image: none');
    // Content scrolling UNDER the title is masked out instead of colliding
    // with the label, and the mask stops are the bar's own height.
    const timeline = ruleBody(
      glass,
      'html[data-chrome="floating"][data-surface="glass"] .app-window[data-desktop] [data-chat-timeline]',
    );
    expect(timeline).toContain('mask-image:');
    expect(timeline).toContain('transparent calc(2.5rem + var(--float-gutter))');
    expect(timeline).toContain('#000 calc(2.5rem + var(--float-gutter) + 10px)');
    // The label's halo follows the material, so it cannot be a canvas shadow
    // over the plane.
    expect(ruleBody(glass, '[data-surface="glass"] .session-title-label')).toContain(
      'var(--glass-halo)',
    );
    // The phone's title line sits between two cards on the same plane; it gives
    // up the canvas band too.
    expect(
      ruleBody(
        glass,
        'html[data-mobile-chrome="floating"][data-surface="glass"] .app-window[data-mobile] [data-mobile-header-title]',
      ),
    ).toContain('background-image: none');
  });

  test('the app-name card starts after a native shell’s own window controls', async () => {
    const css = await readClientCss('floating.css');
    // A floating card cannot hide its paper under the traffic lights the way a
    // flat bar's content does: the card starts where they end and gives up
    // exactly their width, so its right edge stays flush with the card below.
    const appBar = ruleBody(
      css,
      "html[data-chrome='floating'] .app-window[data-desktop] [data-float-bar='app'][data-app-name]",
    );
    expect(appBar).toContain('width: calc(100% - var(--float-gutter) - var(--titlebar-inset-left, 0px))');
    expect(appBar).toContain('margin-left: calc(var(--float-gutter) / 2 + var(--titlebar-inset-left, 0px))');
    // The name is inside that card already; carrying the shell's inset a second
    // time would leave a 5rem hole between the card's edge and the wordmark.
    expect(
      ruleBody(
        css,
        "html[data-chrome='floating'] .app-window[data-desktop] [data-float-bar='app'][data-app-name] .left-bar-wordmark",
      ),
    ).toContain('padding-left: 0.875rem');
    // The flat bar reaches the window edge, so its CONTENT must clear them.
    expect(ruleBody(css, '.left-bar-wordmark')).toContain(
      'max(0.875rem, var(--titlebar-inset-left, 0px))',
    );
  });

  test('a hidden right side keeps its controls bar as a content-sized card', async () => {
    const css = await readClientCss('floating.css');
    // The bar left the collapsed column, so the card's width is the CLUSTER it
    // holds; the title is the flex item that gives way.
    const overlay = ruleBody(css, "html[data-chrome='floating'] .app-window[data-desktop] [data-float-right-bar]");
    expect(overlay).toContain('display: flex');
    expect(overlay).toContain('width: max-content');
    expect(overlay).toContain('pointer-events: auto');
    const bar = ruleBody(css, "html[data-chrome='floating'] .app-window[data-desktop] [data-float-right-bar] [data-float-bar]");
    expect(bar).toContain('width: max-content');
    // The open bar's line starts at the full gutter; the overlay must not sit
    // half a gutter higher when the side is put away.
    expect(bar).toContain('margin-top: var(--float-gutter)');
    const workspace = await Bun.file(
      new URL('./components/layout/desktop-layout/WorkspacePanels.tsx', import.meta.url),
    ).text();
    expect(workspace).toContain('data-float-right-bar');
  });

  test('every group is marked, and the chat is not', async () => {
    const [left, workspace, right, layout, appBar, titleBar, controlsBar] = await Promise.all([
      Bun.file(new URL('./components/layout/desktop-layout/LeftColumn.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/layout/desktop-layout/WorkspacePanels.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/layout/desktop-layout/RightColumn.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/layout/desktop-layout/index.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/layout/left-bar/index.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/layout/session-title-bar/index.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/layout/controls-bar/index.tsx', import.meta.url)).text(),
    ]);
    expect(left).toContain('data-float-card="left"');
    expect(workspace).toContain('data-float-card="editor"');
    expect(right).toContain('data-float-card="right"');
    expect(appBar).toContain('data-float-bar="app"');
    expect(titleBar).toContain('data-session-title=""');
    expect(controlsBar).toContain('data-float-bar="controls"');
    // The chat is the ground: a card marker on `#center-panel` would inset the
    // transcript by the gutter and paint a border around it.
    expect(workspace).not.toMatch(/id="center-panel"[\s\S]{0,300}data-float-card/);
    // The attribute is written on <html> by the setting, so the desktop root
    // only carries its own marker; the CSS is scoped to that pair.
    expect(layout).toContain('data-desktop=""');
  });
});

describe('the editor card top gutter', () => {
  test('the editor card keeps the bars’ top gutter and pays for it in height', async () => {
    const css = await readClientCss('floating.css');
    const editor = ruleBody(
      css,
      "html[data-chrome='floating'] .app-window[data-desktop] [data-float-card='editor']",
    );
    // The editor has no bar above or below it, so it takes the full 5px vertical
    // gutter on both edges, with the cards' half-gutter sides.
    expect(editor).toContain('margin: var(--float-gutter) calc(var(--float-gutter) / 2)');
    // The height pays for BOTH vertical gutters, or the card ends outside its panel.
    expect(editor).toContain('height: calc(100% - var(--float-gutter) - var(--float-gutter))');
  });
});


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
    // tabs strip) are the chat header's 40px, with the notch on the card.
    expect(right).toContain('--mobile-right-drawer-header-height: 2.5rem');
    expect(right).toContain('padding-top: env(safe-area-inset-top, 0px)');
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
    expect(root).toContain('padding-top: env(safe-area-inset-top, 0px)');
    expect(left).toContain('var(--mobile-drawer-header-height');
    expect(left).toContain('var(--mobile-drawer-header-padding-top');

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
    expect(card).toContain('--settings-band-height: 4rem');
    expect(sheet).toContain('padding-top: calc(var(--float-gutter) + env(safe-area-inset-top, 0px))');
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
    expect(surface).toContain('bottom: var(--float-gutter)');
    expect(surface).toContain('height: auto');
    expect(surface).toContain('--mobile-editor-header-height: 2.5rem');
    expect(surface).toContain('border: 1px solid var(--float-hairline)');

    const [modal, band, editor, diff] = await Promise.all([
      Bun.file(new URL('./components/settings/Modal.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/settings/Band.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-right-sidebar/FullEditor.tsx', import.meta.url)).text(),
      Bun.file(new URL('./components/mobile/mobile-right-sidebar/FullDiff.tsx', import.meta.url)).text(),
    ]);
    expect(modal).toContain('data-mobile-settings-card=""');
    expect(modal).toContain('data-mobile-settings-band=""');
    expect(band).toContain('var(--settings-band-height');
    expect(editor).toContain('data-mobile-editor=""');
    expect(diff).toContain('data-mobile-diff=""');
  });
});
