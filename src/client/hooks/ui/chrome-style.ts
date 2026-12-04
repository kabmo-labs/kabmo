/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The single writer for the desktop chrome arrangement.
 *
 * The style is an ATTRIBUTE on `<html>` and CSS is its main consumer, exactly
 * like the surface material and the hairline set. It is written at boot
 * (`initChromeStyle`, before the first render) so a floating install never
 * paints the flat frame first, and on every settings change
 * (`applyChromeStyle`).
 *
 * A REACT reader is needed too, and it reads the same attribute rather than the
 * stored setting: a fact that reaches CSS cannot be re-stated as a prop without
 * the two drifting. The right side's controls bar is the case that forces it —
 * `floating.css` moves it out of the collapsed column, so the layout must not
 * also draw the title bar's fallback toggle.
 */

import { useState } from 'preact/hooks';
import { readKabmoSetting } from '@/shared/lib/settings/client';
import { useKabmoEvent } from '@/client/hooks/ui/window-event';
import {
  CHROME_ATTRIBUTE,
  CHROME_STYLE_SETTING_KEY,
  CHROME_STYLE_WITHOUT_ATTRIBUTE,
  DEFAULT_CHROME_STYLE,
  resolveChromeStyle,
  type ChromeStyle,
} from '@/shared/lib/theme/chrome-style';

/** Announced after `applyChromeStyle` moved the document attribute. */
export const CHROME_STYLE_CHANGED_EVENT = 'omp:chrome-style-changed';

/** The document attribute's value, resolved to a style this build can draw. */
export function readDocumentChromeStyle(): ChromeStyle {
  if (typeof document === 'undefined') return DEFAULT_CHROME_STYLE;
  const raw = document.documentElement.getAttribute(CHROME_ATTRIBUTE);
  // An absent attribute is what CSS paints as `classic`, NOT the shipped
  // default: resolving it to `floating` would make the hook disagree with the
  // document the writer just cleared.
  return raw === null ? CHROME_STYLE_WITHOUT_ATTRIBUTE : resolveChromeStyle(raw);
}

/** Point the document at `style`. */
export function applyChromeStyle(style: unknown): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const resolved = resolveChromeStyle(style);
  const previous = root.getAttribute(CHROME_ATTRIBUTE);
  if (resolved === CHROME_STYLE_WITHOUT_ATTRIBUTE) root.removeAttribute(CHROME_ATTRIBUTE);
  else root.setAttribute(CHROME_ATTRIBUTE, resolved);
  const next = resolved === CHROME_STYLE_WITHOUT_ATTRIBUTE ? null : resolved;
  if (previous === next) return;
  // The attribute is the source the hook reads; the event only wakes a mounted
  // layout. Dispatching after the write is what makes the re-read agree with
  // CSS in the same frame.
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHROME_STYLE_CHANGED_EVENT, { detail: resolved }));
  }
}

/** Apply the stored style before the first render. */
export function initChromeStyle(): void {
  applyChromeStyle(readKabmoSetting<unknown>(CHROME_STYLE_SETTING_KEY));
}

/** The chrome style the document currently carries, subscribed. */
export function useChromeStyle(): ChromeStyle {
  const [style, setStyle] = useState(readDocumentChromeStyle);
  useKabmoEvent(CHROME_STYLE_CHANGED_EVENT, () => setStyle(readDocumentChromeStyle()));
  return style;
}
