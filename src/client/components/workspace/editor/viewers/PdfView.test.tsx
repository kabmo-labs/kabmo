/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The PDF viewer's engine choice.
 *
 * Android's WebView has no PDF plugin, so an `<iframe>` there is a blank tab;
 * the viewer must route to the pdf.js fallback. Everywhere with a native PDF
 * viewer it must keep the iframe, which is why the fallback chunk is never
 * fetched on the desktop/browser path.
 */

import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { installDomGlobals, restoreDomGlobals } from '@/test-support/pristine-globals';
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';
import { pdfViewerFallbackNeeded } from '@/client/components/workspace/editor/viewers/pdf-support';
import { PdfView } from '@/client/components/workspace/editor/viewers/PdfView';

let container: HTMLElement | null = null;

beforeAll(() => {
  installDomGlobals(new Window({ url: 'http://localhost' }));
});

afterEach(() => {
  if (container) render(null, container);
  container?.remove();
  container = null;
  delete window.__kabmoShellHost;
  delete window.kabmoHost;
});

afterAll(() => restoreDomGlobals());

function setNativePdfViewer(enabled: boolean): void {
  Object.defineProperty(navigator, 'pdfViewerEnabled', { configurable: true, value: enabled });
}

async function mountPdf(source: ByteSource, name = 'report.pdf'): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    render(h(PdfView, { source, name }), container as HTMLElement);
  });
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await act(async () => {});
  }
  return container;
}

const blobSource: ByteSource = {
  id: 'blob-report',
  url: 'blob:http://localhost/report',
  loadBytes: null,
  mimeType: 'application/pdf',
};

describe('pdfViewerFallbackNeeded', () => {
  test('a browser with a native PDF viewer keeps the iframe path', () => {
    setNativePdfViewer(true);
    expect(pdfViewerFallbackNeeded()).toBe(false);
  });

  test('an engine that reports no PDF viewer falls back to pdf.js', () => {
    setNativePdfViewer(false);
    expect(pdfViewerFallbackNeeded()).toBe(true);
  });

  test('the Android shell always falls back, even if the flag is undefined', () => {
    setNativePdfViewer(true);
    window.kabmoHost = { post: () => {} };
    expect(pdfViewerFallbackNeeded()).toBe(true);
  });
});

describe('PdfView routing', () => {
  test('a native viewer gets the iframe with the byte URL', async () => {
    setNativePdfViewer(true);
    const el = await mountPdf(blobSource);
    const frame = el.querySelector('iframe');
    expect(frame).not.toBeNull();
    expect(frame?.getAttribute('src')).toBe(blobSource.url);
  });

  test('the Android shell renders the fallback and reports an unreadable source', async () => {
    setNativePdfViewer(true);
    window.__kabmoShellHost = 'android';
    // Settle the lazy chunk before mounting, so the assertion is about the
    // fallback's error state rather than Suspense's loading frame.
    await import('@/client/components/workspace/editor/viewers/PdfJsView');
    const el = await mountPdf({ id: 'unreadable', url: null, loadBytes: null, mimeType: 'application/pdf' });
    expect(el.querySelector('iframe')).toBeNull();
    expect(el.textContent).toContain('This file cannot be read from here.');
  });
});
