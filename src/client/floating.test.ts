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
