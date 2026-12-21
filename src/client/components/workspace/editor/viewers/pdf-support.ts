/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Whether the PDF viewer needs the pdf.js fallback instead of the browser's
 * own `<iframe>` viewer.
 *
 * Chrome, Safari, Firefox, WKWebView and WebView2 ship a PDF plugin and draw
 * an `<iframe src="…pdf">` natively. Android's WebView has no PDF plugin — the
 * frame stays blank — and `navigator.pdfViewerEnabled` is the engine's own
 * report of whether it can show a PDF. The Android shell check is deliberate
 * belt-and-braces: an OEM WebView build that leaves the flag undefined still
 * cannot render the frame, and the shell is the one environment we ship where
 * that is known.
 */

import { shellHost } from '@/client/lib/shell/transport';

export function pdfViewerFallbackNeeded(): boolean {
  if (shellHost() === 'android') return true;
  if (typeof navigator === 'undefined') return false;
  return navigator.pdfViewerEnabled === false;
}
