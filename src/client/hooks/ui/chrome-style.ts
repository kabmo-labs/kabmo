/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The single writer for the desktop chrome arrangement.
 *
 * The style is an ATTRIBUTE on `<html>` and CSS is its only consumer, exactly
 * like the surface material and the hairline set. It is written at boot
 * (`initChromeStyle`, before the first render) so a floating install never
 * paints the flat frame first, and on every settings change
 * (`applyChromeStyle`).
 */

import { readKabmoSetting } from '@/shared/lib/settings/client';
import {
  CHROME_ATTRIBUTE,
  CHROME_STYLE_SETTING_KEY,
  CHROME_STYLE_WITHOUT_ATTRIBUTE,
  resolveChromeStyle,
} from '@/shared/lib/theme/chrome-style';

/** Point the document at `style`. */
export function applyChromeStyle(style: unknown): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const resolved = resolveChromeStyle(style);
  if (resolved === CHROME_STYLE_WITHOUT_ATTRIBUTE) root.removeAttribute(CHROME_ATTRIBUTE);
  else root.setAttribute(CHROME_ATTRIBUTE, resolved);
}

/** Apply the stored style before the first render. */
export function initChromeStyle(): void {
  applyChromeStyle(readKabmoSetting<unknown>(CHROME_STYLE_SETTING_KEY));
}
