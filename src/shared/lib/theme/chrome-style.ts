/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * How the DESKTOP chrome is arranged, as ONE of two styles.
 *
 * This is a PRESENTATION choice over one shell:
 *
 *  - `classic`  — flat chrome. The app bar, session title bar and controls bar
 *    sit at the top of their columns, and the panels are flat surfaces, exactly
 *    as an upgrade expects.
 *  - `floating` — every chrome surface is its own card with a 1px border,
 *    12px radius, gutter and shadow, while the chat timeline stays the ground.
 *    The pixels live in `src/client/floating.css`, keyed by `[data-chrome]`.
 *
 * The style reaches the document as `data-chrome` on `<html>`, never as a prop:
 * the top bars, the panels and the footer are separate subtrees, and a prop
 * would be one call site each. The CSS is scoped to `.app-window[data-desktop]`,
 * so the phone (whose drawers already own the screen) is untouched.
 *
 * `classic` is what CSS paints with no attribute; `floating` is the shipped
 * default, so a fresh install starts with its chrome as cards.
 */

export type ChromeStyle = 'classic' | 'floating';

/** The style a fresh install — or any stored value this build cannot draw — resolves to. */
export const DEFAULT_CHROME_STYLE: ChromeStyle = 'floating';

/**
 * The style CSS paints when `data-chrome` is absent. `classic` is the absence
 * of the attribute, so a writer REMOVES it rather than writing `classic`. This
 * is deliberately not the shipped default (`floating`).
 */
export const CHROME_STYLE_WITHOUT_ATTRIBUTE: ChromeStyle = 'classic';

/** Document attribute carrying the style. Read by CSS only. */
export const CHROME_ATTRIBUTE = 'data-chrome';

/** `app_settings` key holding the DESKTOP style, in the `kabmo_settings` blob. */
export const CHROME_STYLE_SETTING_KEY = 'chromeStyle';

/** `app_settings` key holding the PHONE style. Independent on purpose: a user may
 *  want the card chrome on the phone and the flat frame on the desktop. */
export const MOBILE_CHROME_STYLE_SETTING_KEY = 'mobileChromeStyle';

/** Document attribute carrying the PHONE style. Read by CSS only. */
export const MOBILE_CHROME_ATTRIBUTE = 'data-mobile-chrome';

/** The phone ships floating by default. */
export const DEFAULT_MOBILE_CHROME_STYLE: ChromeStyle = 'floating';

/** Every style, in the order the settings control lists them. */
export const CHROME_STYLES = ['classic', 'floating'] as const;

export function isChromeStyle(value: unknown): value is ChromeStyle {
  return value === 'classic' || value === 'floating';
}

export function resolveChromeStyle(value: unknown): ChromeStyle {
  return isChromeStyle(value) ? value : DEFAULT_CHROME_STYLE;
}

/** The PHONE style for a stored value; its default is floating, not classic. */
export function resolveMobileChromeStyle(value: unknown): ChromeStyle {
  return isChromeStyle(value) ? value : DEFAULT_MOBILE_CHROME_STYLE;
}

export interface ChromeStyleCopy {
  label: string;
  description: string;
  caption: string;
}

export const CHROME_STYLE_COPY: Record<ChromeStyle, ChromeStyleCopy> = {
  classic: {
    label: 'Classic',
    description: 'Flat chrome. The bars sit on the panel edges and every surface is one plane.',
    caption: 'Flat · no gutters',
  },
  floating: {
    label: 'Floating',
    description:
      'Every chrome surface is its own card with a border, radius and gutter. The chat stays the ground.',
    caption: 'Cards · 5px gutter',
  },
};
