/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The single writer for the PHONE chrome arrangement.
 *
 * A second attribute (`data-mobile-chrome`) rather than a second value on
 * `data-chrome`, because the two settings are independent: a user may keep the
 * flat desktop frame and the floating phone drawers. CSS scopes it to the mobile
 * `.app-window`, so the attribute is inert in the desktop layout.
 */

import { useState } from 'preact/hooks';
import { readKabmoSetting } from '@/shared/lib/settings/client';
import { useKabmoEvent } from '@/client/hooks/ui/window-event';
import {
  CHROME_STYLE_WITHOUT_ATTRIBUTE,
  DEFAULT_MOBILE_CHROME_STYLE,
  MOBILE_CHROME_ATTRIBUTE,
  MOBILE_CHROME_STYLE_SETTING_KEY,
  resolveMobileChromeStyle,
  type ChromeStyle,
} from '@/shared/lib/theme/chrome-style';

/** Announced after the phone attribute moved. */
export const MOBILE_CHROME_STYLE_CHANGED_EVENT = 'omp:mobile-chrome-style-changed';

/**
 * The attribute's value, resolved for a phone.
 *
 * An ABSENT attribute is what the writer leaves for `classic`, not the shipped
 * default; resolving it to floating would make the hook disagree with the
 * document `applyMobileChromeStyle` just cleared.
 */
export function readDocumentMobileChromeStyle(): ChromeStyle {
  if (typeof document === 'undefined') return DEFAULT_MOBILE_CHROME_STYLE;
  const raw = document.documentElement.getAttribute(MOBILE_CHROME_ATTRIBUTE);
  return raw === null ? CHROME_STYLE_WITHOUT_ATTRIBUTE : resolveMobileChromeStyle(raw);
}

export function applyMobileChromeStyle(style: unknown): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const resolved = resolveMobileChromeStyle(style);
  const previous = root.getAttribute(MOBILE_CHROME_ATTRIBUTE);
  if (resolved === CHROME_STYLE_WITHOUT_ATTRIBUTE) root.removeAttribute(MOBILE_CHROME_ATTRIBUTE);
  else root.setAttribute(MOBILE_CHROME_ATTRIBUTE, resolved);
  const next = resolved === CHROME_STYLE_WITHOUT_ATTRIBUTE ? null : resolved;
  if (previous === next) return;
  // The attribute is the source the hook reads; the event only wakes a mounted
  // drawer. Dispatch after the write so the re-read agrees with CSS.
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MOBILE_CHROME_STYLE_CHANGED_EVENT, { detail: resolved }));
  }
}

/** The phone chrome style currently on the document, subscribed. */
export function useMobileChromeStyle(): ChromeStyle {
  const [style, setStyle] = useState(readDocumentMobileChromeStyle);
  useKabmoEvent(MOBILE_CHROME_STYLE_CHANGED_EVENT, () => setStyle(readDocumentMobileChromeStyle()));
  return style;
}

export function initMobileChromeStyle(): void {
  applyMobileChromeStyle(readKabmoSetting<unknown>(MOBILE_CHROME_STYLE_SETTING_KEY));
}
