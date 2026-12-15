/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Dark mode for a drawn `.drawio` page.
 *
 * The library draws a cell's default colours as `var(--drawio-stroke, #000000)`
 * and friends, so the SVG is rethemable only through the custom properties it
 * inherits from the preview box. The defect this pins: without the block in
 * `tailwind.css` a default connector is a black line on dark paper — the
 * diagram renders and is invisible. `drawio-pages.test.ts` pins the library
 * side (the fallbacks are still emitted); this file pins our side (the
 * fallbacks are remapped) and the contrast the mapping has to keep on every
 * dark palette, including user-defined ones, which a theme-id list would miss.
 */

import { describe, expect, test } from 'bun:test';
import { THEMES } from '@/shared/lib/theme/catalog';
import { contrastRatio } from '@/shared/lib/theme/legibility';
import { readClientCss as read, ruleBody } from '@/test-support/glass-css';

const DARK_PREVIEW = "[data-theme-variant='dark'] .drawio-preview";

describe('drawio preview dark mode', () => {
  test('remaps the library defaults through the palette tokens', async () => {
    const css = await read('./tailwind.css');
    const body = ruleBody(css, DARK_PREVIEW);

    // The four defaults that describe paint. `--drawio-background` stays
    // transparent (the stage paints the page) and `--drawio-placeholder` is
    // already a mid grey that clears every dark paper.
    expect(body).toContain('--drawio-fill: var(--theme-canvas);');
    expect(body).toContain('--drawio-stroke: var(--theme-ink);');
    expect(body).toContain('--drawio-text: var(--theme-ink);');
    expect(body).toContain('--drawio-label-background: var(--theme-paper);');

    // A literal would be a second palette table that a new theme cannot join.
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  test('the mapping keeps text and lines legible on every dark palette', () => {
    const failures: string[] = [];
    for (const palette of THEMES.filter((theme) => theme.variant === 'dark')) {
      const textOnShape = contrastRatio(palette.ink, palette.canvas);
      const textOnPage = contrastRatio(palette.ink, palette.paper);
      const lineOnShape = contrastRatio(palette.ink, palette.canvas);
      if (textOnShape < 4.5) failures.push(`${palette.id} text/fill ${textOnShape.toFixed(2)}:1`);
      if (textOnPage < 4.5) failures.push(`${palette.id} text/page ${textOnPage.toFixed(2)}:1`);
      if (lineOnShape < 3) failures.push(`${palette.id} stroke/fill ${lineOnShape.toFixed(2)}:1`);
    }
    expect(failures).toEqual([]);
  });
});
