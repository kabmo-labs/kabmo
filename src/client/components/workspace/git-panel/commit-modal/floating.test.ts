/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The commit HISTORY and GRAPH view is one floating card on the phone.
 *
 * The modal is full-bleed in the classic chrome (`w-full h-full rounded-none
 * border-0`), so the floating contract is CSS: a gutter, a card surface, and
 * the notch on the scrim instead of inside the card's own padding.
 */

import { describe, expect, test } from 'bun:test';
import { readClientCss, ruleBody } from '@/test-support/glass-css';

const PHONE = "html[data-mobile-chrome='floating'] .app-window[data-mobile]";

describe('the phone floating commit history', () => {
  test('the history and graph view is one card with the notch on the scrim', async () => {
    const css = await readClientCss('floating.css');
    const scrim = ruleBody(css, `${PHONE} [data-mobile-history]`);
    expect(scrim).toContain(
      'padding-top: calc(var(--float-gutter) + env(safe-area-inset-top, 0px))',
    );

    const card = ruleBody(css, `${PHONE} [data-mobile-history-card]`);
    expect(card).toContain('border: 1px solid var(--float-hairline)');
    expect(card).toContain('border-radius: var(--float-radius)');
    expect(card).toContain('background-color: var(--float-surface)');
    // The card's own top safe-area inset would reserve the notch twice.
    expect(card).toContain('padding-top: 0');

    expect(ruleBody(css, `${PHONE} [data-mobile-history-header]`)).toContain(
      'background-color: transparent',
    );

    const [modal, header] = await Promise.all([
      Bun.file(new URL('./index.tsx', import.meta.url)).text(),
      Bun.file(new URL('./Header.tsx', import.meta.url)).text(),
    ]);
    expect(modal).toContain('data-mobile-history=""');
    expect(modal).toContain('data-mobile-history-card=""');
    expect(header).toContain('data-mobile-history-header=""');
  });
});
