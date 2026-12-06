/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The transcript reserves the session title it scrolls under.
 *
 * The desktop title bar is an OVERLAY (`chat-title-overlay` in
 * `WorkspacePanels`), not a row above the transcript. The first row of a chat
 * that does not fill the pane — a new session's first user prompt — therefore
 * opens at `scrollTop: 0` directly underneath the bar and is painted over by
 * the title. The bar and the reserve read one height, and the floating chrome
 * raises that height by its gutter, so the two cannot drift.
 *
 * The reserve is padding on the SCROLLER, never on the pane: a longer
 * transcript still slides under the bar, which is what its canvas gradient and
 * the glass mask are for.
 */

import { describe, expect, test } from 'bun:test';
import { readClientCss, ruleBody } from '@/test-support/glass-css';

describe('session title overlay', () => {
  test('one height sizes the bar and the transcript reserve under it', async () => {
    const [tailwind, floating] = await Promise.all([
      readClientCss('tailwind.css'),
      readClientCss('floating.css'),
    ]);
    expect(tailwind).toContain('--chat-title-height: 2.5rem;');
    expect(ruleBody(tailwind, '[data-session-title]')).toContain(
      'height: var(--chat-title-height)',
    );
    // The bar plus the reading gutter the scroller already had at its top.
    expect(ruleBody(tailwind, '.app-window[data-desktop] [data-chat-scroller]')).toContain(
      'padding-top: calc(var(--chat-title-height) + 1rem)',
    );
    // Floating is the same line pushed down by the window's gutter.
    expect(
      ruleBody(floating, "html[data-chrome='floating'] .app-window[data-desktop]"),
    ).toContain('--chat-title-height: calc(2.5rem + var(--float-gutter))');
  });

  test('the glass mask stops at the same height', async () => {
    const glass = await readClientCss('glass.css');
    const timeline = ruleBody(
      glass,
      'html[data-chrome="floating"][data-surface="glass"] .app-window[data-desktop] [data-chat-timeline]',
    );
    expect(timeline).toContain('transparent var(--chat-title-height)');
    expect(timeline).toContain('#000 calc(var(--chat-title-height) + 10px)');
  });
});
